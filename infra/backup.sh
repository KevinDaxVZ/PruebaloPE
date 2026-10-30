#!/usr/bin/env bash
# Backup diario: base de datos + fotos (media) + rostros (private), cifrado con BACKUP_PASSPHRASE.
#   infra/backup.sh                       # crea infra/backups/pruebatelope-AAAA-MM-DD.tar.gz.gpg
#   cron:  30 3 * * *  /ruta/infra/backup.sh >> /var/log/pruebatelope-backup.log 2>&1
# Si BACKUP_REMOTE tiene un destino rclone (p. ej. r2:pruebatelope-backups), se copia fuera del servidor.
# Restaurar: ver docs/despliegue.md
set -euo pipefail
cd "$(dirname "$0")"
set -a; source .env; set +a
: "${BACKUP_PASSPHRASE:?falta BACKUP_PASSPHRASE en infra/.env}"

KEEP_DAYS=14
OUT=backups
NAME="pruebatelope-$(date +%F)"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

docker compose exec -T postgres pg_dump -U tienda -Fc tienda > "$TMP/db.dump"
# Volúmenes de la API (media y private) tal como los ve el contenedor
docker compose exec -T api tar -C /app -cf - media private > "$TMP/files.tar"

tar -C "$TMP" -czf - db.dump files.tar |
  gpg --batch --yes --pinentry-mode loopback --passphrase "$BACKUP_PASSPHRASE" -c -o "$OUT/$NAME.tar.gz.gpg"
chmod 600 "$OUT/$NAME.tar.gz.gpg"

find "$OUT" -name 'pruebatelope-*.tar.gz.gpg' -mtime +"$KEEP_DAYS" -delete

if [ -n "${BACKUP_REMOTE:-}" ]; then
  rclone copy "$OUT/$NAME.tar.gz.gpg" "$BACKUP_REMOTE"
  rclone delete --min-age "${KEEP_DAYS}d" "$BACKUP_REMOTE"
fi
echo "$(date -Is) backup ok: $OUT/$NAME.tar.gz.gpg ($(du -h "$OUT/$NAME.tar.gz.gpg" | cut -f1))"
