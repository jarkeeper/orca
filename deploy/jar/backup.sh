#!/bin/sh
set -eu
umask 077
file="/var/backups/jar/$(date -u +%F).db"
sqlite3 /var/lib/jar-core/jar.db ".backup '$file'"
test "$(sqlite3 "$file" 'pragma integrity_check;')" = ok
find /var/backups/jar -name '*.db' -mtime +6 -delete
