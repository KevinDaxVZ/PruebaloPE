# 001 — Stack: Next.js + FastAPI

- **Decisión:** monorepo con `apps/web` (Next.js 16, React 19, Tailwind 4) y `apps/api` (FastAPI, SQLAlchemy 2 async, Alembic, Postgres).
- **Por qué:** SSR/ISR para SEO del catálogo; React Three Fiber para el avatar; Python para la parte de IA (rembg, try-on) en el mismo ecosistema que la API.
- **Descartado:** Astro (bueno para contenido, pero la tienda es muy interactiva: carrito, probador, paneles).
