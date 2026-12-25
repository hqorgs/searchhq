#!/usr/bin/env bash
# Install or update the shared zig-search pool on the HQ host. Runs there as
# root, sent by scripts/pool/deploy.ts. Safe to run again: it keeps the data and
# the key, and puts the previous engine back when the new one does not answer.
#
#   provision.sh <commit> <path of the uploaded binary> [--rotate-key]
#
# backup.sh and restore-drill.sh must lie beside it.
#
# The host is shared with every HQ app, so the pool gets a filesystem of a fixed
# size and hard memory and CPU limits: it can run out itself, never them.
set -euo pipefail

commit=${1:?commit}
upload=${2:?binary}
rotate=${3:-}
backup=$(dirname "$0")/backup.sh
drill=$(dirname "$0")/restore-drill.sh
[[ $commit =~ ^[0-9a-f]{40}$ ]] || { echo "Not a full commit: $commit" >&2; exit 2; }
[[ -f $upload ]] || { echo "No such file: $upload" >&2; exit 2; }
[[ -f $backup ]] || { echo "No such file: $backup" >&2; exit 2; }
[[ -f $drill ]] || { echo "No such file: $drill" >&2; exit 2; }

readonly VOLUME=/data
readonly HOME_DIR=$VOLUME/searchhq
readonly IMAGE=$HOME_DIR/pool.img
readonly MOUNT=$HOME_DIR/pool
readonly IMAGE_GB=1
# Other apps publish large releases to this volume; leave them room.
readonly KEEP_FREE_GB=10
readonly BIN_DIR=/opt/searchhq-pool
readonly ETC=/etc/searchhq
readonly OWNER=searchhq-pool
# The app's, on loopback: the only one that takes the root key.
readonly PORT=8118
# The one for the proxy, and so for customers. backup.sh checks its copies on 8119.
readonly PUBLIC_PORT=8120
readonly UNIT=searchhq-pool.service
readonly MOUNT_UNIT=data-searchhq-pool.mount

mountpoint -q "$VOLUME" || { echo "$VOLUME is not mounted; refusing to use the system disk." >&2; exit 1; }

for port in "$PORT" "$PUBLIC_PORT"; do
  owner_of_port=$(ss -ltnpH "sport = :$port" || true)
  if [[ -n $owner_of_port ]] && ! { [[ $owner_of_port == *'"zig-search"'* ]] && systemctl is-active -q "$UNIT"; }; then
    echo "Port $port is taken by something else." >&2
    exit 1
  fi
done

id -u "$OWNER" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir "$MOUNT" --shell /usr/sbin/nologin "$OWNER"

# --- storage ---------------------------------------------------------------
install -d -m 0755 "$HOME_DIR"
if [[ ! -f $IMAGE ]]; then
  free_gb=$(df --output=avail -BG "$VOLUME" | tail -1 | tr -dc '0-9')
  if ((free_gb - IMAGE_GB < KEEP_FREE_GB)); then
    echo "$VOLUME has ${free_gb} GB free; the pool needs $IMAGE_GB and must leave $KEEP_FREE_GB." >&2
    exit 1
  fi
  # Allocated in full now, so the pool can never find the volume full later.
  fallocate -l "${IMAGE_GB}G" "$IMAGE.new"
  chmod 0600 "$IMAGE.new"
  mkfs.ext4 -q -F -m 0 -L searchhq-pool "$IMAGE.new"
  mv "$IMAGE.new" "$IMAGE"
fi
install -d -m 0755 "$MOUNT"
cat > "/etc/systemd/system/$MOUNT_UNIT" <<UNIT
[Unit]
Description=SearchHQ search pool data
RequiresMountsFor=$VOLUME

[Mount]
What=$IMAGE
Where=$MOUNT
Type=ext4
Options=loop,noatime,nodev,nosuid,noexec

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable --now "$MOUNT_UNIT"
mountpoint -q "$MOUNT" || { echo "$MOUNT did not mount." >&2; exit 1; }
install -d -m 0700 -o "$OWNER" -g "$OWNER" "$MOUNT/data"

# --- engine ----------------------------------------------------------------
previous=$(readlink "$BIN_DIR/current" 2>/dev/null || true)
reinstall=
[[ $previous == "$commit" ]] && reinstall=1
install -d -m 0755 "$BIN_DIR" "$BIN_DIR/$commit"
install -m 0755 "$upload" "$BIN_DIR/$commit/zig-search"

# Every engine has its unit beside it, and `use` installs the two together: an
# older one does not know the options of a newer one, and would not start with them.
if [[ -n $previous && ! -f $BIN_DIR/$previous/$UNIT && -f /etc/systemd/system/$UNIT ]]; then
  cp "/etc/systemd/system/$UNIT" "$BIN_DIR/$previous/$UNIT"
fi
cat > "$BIN_DIR/$commit/$UNIT" <<UNIT
[Unit]
Description=SearchHQ search pool (zig-search)
After=network.target
RequiresMountsFor=$MOUNT
StartLimitIntervalSec=0

[Service]
User=$OWNER
Group=$OWNER
EnvironmentFile=$ETC/pool.env
ExecStart=$BIN_DIR/current/zig-search serve $MOUNT/data --host 127.0.0.1 --port $PUBLIC_PORT --admin-port $PORT --trusted-proxies 127.0.0.1 --threads 4 --cache-mb 64 --cors-origins * --slow-query-ms 500
Restart=always
RestartSec=2
TimeoutStopSec=60
UMask=0077
LimitNOFILE=65536
TasksMax=128
MemoryHigh=1G
MemoryMax=1536M
MemorySwapMax=512M
CPUWeight=50
CPUQuota=150%
IOWeight=50
NoNewPrivileges=true
CapabilityBoundingSet=
PrivateTmp=true
PrivateDevices=true
ProtectSystem=strict
ProtectHome=true
ProtectProc=invisible
ProtectClock=true
ProtectHostname=true
ProtectKernelLogs=true
ProtectKernelModules=true
ProtectKernelTunables=true
ProtectControlGroups=true
RestrictAddressFamilies=AF_INET AF_INET6
RestrictNamespaces=true
RestrictRealtime=true
RestrictSUIDSGID=true
LockPersonality=true
MemoryDenyWriteExecute=true
SystemCallArchitectures=native
SystemCallFilter=@system-service
InaccessiblePaths=-$ETC
ReadWritePaths=$MOUNT/data

[Install]
WantedBy=multi-user.target
UNIT

# Opening a lot of data takes a while. An engine that crashes is given up at once,
# after a few restarts, rather than at the end of the wait.
healthy() {
  local deadline=$((SECONDS + 300))
  while ((SECONDS < deadline)); do
    curl -fsS -m 2 -o /dev/null "http://127.0.0.1:$PORT/health" 2>/dev/null && systemctl is-active -q "$UNIT" && return 0
    (($(systemctl show -p NRestarts --value "$UNIT" 2>/dev/null || echo 0) < 5)) || return 1
    sleep 0.5
  done
  return 1
}

use() {
  install -m 0644 "$BIN_DIR/$1/$UNIT" "/etc/systemd/system/$UNIT"
  ln -sfn "$1" "$BIN_DIR/current.new"
  mv -T "$BIN_DIR/current.new" "$BIN_DIR/current"
  systemctl daemon-reload
  systemctl enable -q "$UNIT"
  systemctl reset-failed "$UNIT" 2>/dev/null || true
  systemctl restart "$UNIT"
}

# --- backup ----------------------------------------------------------------
install -m 0755 "$backup" "$BIN_DIR/backup.sh"
cat > /etc/systemd/system/searchhq-pool-backup.service <<UNIT
[Unit]
Description=Back up the SearchHQ search pool
RequiresMountsFor=$MOUNT

[Service]
Type=oneshot
ExecStart=$BIN_DIR/backup.sh
# Whatever stopped it, the pool must be able to write again.
ExecStopPost=-/usr/sbin/fsfreeze --unfreeze $MOUNT
TimeoutStartSec=20min
Nice=15
IOSchedulingClass=idle
MemoryMax=1G
UNIT
cat > /etc/systemd/system/searchhq-pool-backup.timer <<UNIT
[Unit]
Description=Back up the SearchHQ search pool every night

[Timer]
# Before the host's own upload at 03:30 (hq-db-backup.timer), which takes this copy along.
OnCalendar=*-*-* 03:00:00 UTC
RandomizedDelaySec=10min
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable -q --now searchhq-pool-backup.timer
# The engine does not wait for it: the app says when the drill has not passed.
bash "$drill" || echo "The weekly restore of the database backup is not installed." >&2

# An older engine can be put back, but not the data a newer one has changed.
if [[ -n $previous && $previous != "$commit" ]]; then
  systemctl start searchhq-pool-backup.service || { echo "The backup failed, so the engine was not changed." >&2; exit 1; }
fi

# --- root key --------------------------------------------------------------
# Made here and never printed. The app reads pool.key through
# ZIG_SEARCH_POOL_ADMIN_KEY_FILE (config/cloud.ts); the engine reads pool.env.
# Right before the restart below: until then the engine knows the old key only,
# and a failed backup must not leave the app with one it refuses.
install -d -m 0700 "$ETC"
(
  umask 077
  if [[ ! -s $ETC/pool.key || $rotate == --rotate-key ]]; then
    openssl rand -hex 32 > "$ETC/pool.key.new"
    mv "$ETC/pool.key.new" "$ETC/pool.key"
  fi
  printf 'ZIG_SEARCH_ADMIN_KEY=%s\n' "$(cat "$ETC/pool.key")" > "$ETC/pool.env"
)

use "$commit" || true
# It listens for the app first, and for the proxy a moment later.
if ! healthy || ! curl -fsS -m 5 --retry 5 --retry-delay 1 --retry-connrefused -o /dev/null "http://127.0.0.1:$PUBLIC_PORT/health"; then
  echo "The engine at $commit did not answer:" >&2
  journalctl -u "$UNIT" -n 20 --no-pager >&2 || true
  if [[ -n $previous && $previous != "$commit" ]]; then
    use "$previous" || true
    if healthy; then
      echo "Put $previous back." >&2
    else
      # It may be unable to read what the newer one has written.
      echo "$previous does not answer either. The backup made before this upgrade is $(ls -1t "$HOME_DIR/backups"/pool-*.tar.gz | head -1)." >&2
      echo "Put it back as README.md says under \"Search pool\"." >&2
    fi
  else
    systemctl stop "$UNIT" || true
  fi
  exit 1
fi

# Keep the engine in use and the one before it. Installing the same one again
# says nothing about which came before, so then all of them stay.
[[ -n $reinstall ]] || for old in "$BIN_DIR"/*/; do
  name=$(basename "$old")
  if [[ $name =~ ^[0-9a-f]{40}$ && $name != "$commit" && $name != "$previous" ]]; then
    rm -r -- "$BIN_DIR/$name"
  fi
done
systemctl start searchhq-pool-backup.service || { echo "The engine runs, but its backup failed." >&2; exit 1; }
echo "The pool runs zig-search ${commit:0:7} on 127.0.0.1, port $PUBLIC_PORT for the proxy and $PORT for the app, and is backed up every night."
