#!/usr/bin/env bash
# Copy the search pool's data, check that an engine can open the copy, and keep
# the newest few, and the last one of each recent day. provision.sh installs it on the HQ host, where
# searchhq-pool-backup.timer runs it as root every night.
#
# The copies stay on the same machine. hq-db-backup.timer uploads the newest one
# to S3 half an hour later, so losing the host loses a day at most.
set -euo pipefail

readonly HOME_DIR=/data/searchhq
readonly MOUNT=$HOME_DIR/pool
readonly BACKUPS=$HOME_DIR/backups
# The app's monitoring reads how old this is (app/Support/watch.ts).
readonly STAMP=$HOME_DIR/backup-ok
readonly ENGINE=/opt/searchhq-pool/current/zig-search
readonly OWNER=searchhq-pool
readonly KEEP=3
readonly CHECK_UNIT=searchhq-pool-backup-check.service
readonly KEEP_FREE_GB=6

umask 077
mountpoint -q "$MOUNT" || { echo "$MOUNT is not mounted." >&2; exit 1; }
install -d -m 0711 "$BACKUPS"
free_gb=$(df --output=avail -BG "$HOME_DIR" | tail -1 | tr -dc '0-9')
used_gb=$(($(du -s --block-size=1M "$MOUNT/data" | cut -f1) / 1024 + 1))
if ((free_gb - 2 * used_gb < KEEP_FREE_GB)); then
  echo "Only ${free_gb} GB free on /data; a copy needs $((2 * used_gb)) and must leave $KEEP_FREE_GB." >&2
  exit 1
fi

started=$(date '+%Y-%m-%d %H:%M:%S')
work=$(mktemp -d "$BACKUPS/.new.XXXXXX")
frozen=
cleanup() {
  [[ -z $frozen ]] || fsfreeze --unfreeze "$MOUNT" || true
  systemctl stop "$CHECK_UNIT" 2>/dev/null || true
  rm -rf -- "$work"
}
trap cleanup EXIT

# Writes wait while the filesystem is still, so the copy is of one moment, as
# if the power had gone: what the engine's log is made to recover from.
frozen=1
fsfreeze --freeze "$MOUNT"
timeout 45 cp -a "$MOUNT/data" "$work/data"
fsfreeze --unfreeze "$MOUNT"
frozen=

# An engine opens the copy, checking every checksum, and must list what is in it.
chmod 0711 "$work"
port=8119
[[ -z $(ss -ltnH "sport = :$port") ]] || { echo "Port $port is taken, so the copy cannot be checked." >&2; exit 1; }
key=$(openssl rand -hex 32)
(umask 077 && printf 'ZIG_SEARCH_ADMIN_KEY=%s\n' "$key" > "$work/check.env" && printf 'header = "Authorization: Bearer %s"\n' "$key" > "$work/check.curl")
systemd-run --quiet --unit="$CHECK_UNIT" --uid="$OWNER" --gid="$OWNER" \
  -p EnvironmentFile="$work/check.env" -p MemoryMax=1G -p CPUQuota=100% -p Nice=15 \
  "$(readlink -f "$ENGINE")" serve "$work/data" --check --host 127.0.0.1 --port "$port" --threads 1
listed=
for _ in $(seq 240); do
  if listed=$(curl -fsS -m 5 -K "$work/check.curl" "http://127.0.0.1:$port/v1/namespaces" 2>/dev/null); then break; fi
  systemctl is-active -q "$CHECK_UNIT" || break
  sleep 0.5
done
damaged=$(journalctl -u "$CHECK_UNIT" --since "$started" -o cat | grep -c '"level":"error"' || true)
systemctl stop "$CHECK_UNIT" 2>/dev/null || true
[[ $listed == *'"namespaces"'* && $damaged == 0 ]] || { echo "The copy did not open cleanly: journalctl -u $CHECK_UNIT" >&2; exit 1; }
rm -f -- "$work/check.env" "$work/check.curl"

name=pool-$(date -u +%Y%m%dT%H%M%SZ).tar.gz
tar -C "$work" -czf "$work/$name" data
mv "$work/$name" "$BACKUPS/$name"
touch "$STAMP"
chmod 0644 "$STAMP"

# The newest stay, and the last of each of the newest days: every deploy makes a
# copy too, and a few in an evening must not replace yesterday's. A name sorts by its time.
find "$BACKUPS" -maxdepth 1 -name 'pool-*.tar.gz' -printf '%f\n' | sort -r | awk -v keep="$KEEP" '
  { day = substr($0, 6, 8); last = !(day in seen); if (last) { seen[day] = 1; days++ } }
  NR > keep && !(last && days <= keep)
' | while read -r old; do rm -- "$BACKUPS/$old"; done
echo "Kept $BACKUPS/$name ($(du -h "$BACKUPS/$name" | cut -f1))."
