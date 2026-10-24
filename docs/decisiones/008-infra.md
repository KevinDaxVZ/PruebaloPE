# 008 — Infra

- **Decisión:** desarrollo local; producción en un solo VPS Linux con Docker Compose + Caddy (HTTPS automático). Imágenes en disco al inicio (S3/R2 más adelante).
- **Por qué:** barato y simple al empezar (VPS 4 vCPU / 8 GB alcanza salvo la IA de fase B).
- **Pendiente:** SMTP real, dominio, backups de Postgres.
