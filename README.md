# PruébateloPE: tienda de ropa con probador virtual

Marketplace de moda (admin, socios que publican prendas, clientes) con avatar 3D para probarse la ropa.
El nombre se cambia en `apps/web/src/lib/site.ts`, `components/logo.tsx` y `APP_NAME` de la API (ver docs/decisiones/010-nombre.md).

| Carpeta | Qué es |
|---|---|
| `apps/web` | Next.js 16 + Tailwind 4 (frontend) |
| `apps/api` | FastAPI + SQLAlchemy + Alembic (backend) |
| `apps/ai` | Servicios de IA (rostro, try-on), fases 5 y 8 |
| `infra` | Docker Compose + Caddy para producción |
| `.agent_workspace` | Arquitectura y tablero del equipo `dev-team` |

## Desarrollo local (sin Docker)

```bash
scripts/dev.sh                     # Postgres local + API :8000 + web :3000
```

Primera vez:

```bash
cd apps/api && cp .env.example .env    # pon un JWT_SECRET
cd apps/api && uv run alembic upgrade head && uv run python -m app.cli seed-categories
cd apps/api && uv run python -m app.cli create-admin tu@correo.com "Tu Nombre"
cd apps/web && pnpm install
```

- Web: http://localhost:3000 · Docs API: http://localhost:8000/docs
- Sin `SMTP_HOST`, los correos (verificación, recuperar contraseña, invitación a socios) se imprimen en la consola de la API.

## Tests

```bash
cd apps/api && uv run pytest && uv run ruff check .
cd apps/web && pnpm lint && pnpm build
```

## Producción (un servidor Linux)

```bash
cd infra && cp .env.example .env   # dominio, contraseñas, SMTP
docker compose up -d --build
docker compose exec api python -m app.cli seed-categories
docker compose exec api python -m app.cli create-admin tu@correo.com "Tu Nombre"
```

Caddy saca el certificado HTTPS solo, cuando el DNS del dominio apunta al servidor.
