#!/usr/bin/env bash
# Prove every week that SearchHQ's off-site database backup can be restored.
# Installs a timer on the HQ host, as root; provision.sh runs it, and it can be
# run alone and again at any time. The drill itself is the host's own
# (pg19-restore-drill.ts): it downloads the day's backup from S3, restores it
# into a scratch database, compares it with the live one and drops it.
set -euo pipefail

readonly DRILL=/usr/local/sbin/pg19-restore-drill.ts
# The app watches it once SEARCHHQ_RESTORE_STAMP in config/cloud.ts names it.
readonly STAMP=/data/searchhq/restore-ok

[[ -f $DRILL ]] || { echo "No such file: $DRILL. The database backup is not tested." >&2; exit 1; }

cat > /etc/systemd/system/searchhq-restore-drill.service <<UNIT
[Unit]
Description=Restore SearchHQ's newest off-site database backup into a scratch database
After=postgresql@19-main.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/bun $DRILL searchhq
# Only after a drill that passed.
ExecStartPost=/usr/bin/touch $STAMP
TimeoutStartSec=30min
Nice=15
IOSchedulingClass=idle
UNIT
cat > /etc/systemd/system/searchhq-restore-drill.timer <<UNIT
[Unit]
Description=Test SearchHQ's off-site database backup every week

[Timer]
# After the host's upload at 03:30 (hq-db-backup.timer): the drill takes the same day's backup.
OnCalendar=Sun *-*-* 04:30:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable -q --now searchhq-restore-drill.timer
echo "The database backup is restored as a test every Sunday."
