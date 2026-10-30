# PruébateloPE — guía rápida para entrar al proyecto

Antes se llamaba Vestidor (y Smart Dress App en el curso de la UTP); ver docs/decisiones/010-nombre.md.
Marketplace de ropa para Perú (estilo Falabella) con probador virtual: admin agrega socias, socias suben prendas,
clientes compran. Diferencial: avatar 3D con medidas reales y rostro desde foto que se prueba las prendas a su talla.

Leer según la tarea:
- `README.md` — instalación y comandos.
- `docs/decisiones/` — por qué se eligió cada cosa (no re-discutir sin motivo nuevo).
- `.agent_workspace/board.md` — estado por fases y notas de cada función implementada (añadir una sección al terminar algo).
- `.agent_workspace/arch.md` — plan y arquitectura originales.
- `apps/web/AGENTS.md` — Next.js 16 tiene cambios: leer `node_modules/next/dist/docs/` antes de usar APIs nuevas.

## Levantar en local
```bash
scripts/dev-db.sh start      # Postgres propio en ~/.local/share/tienda-pg, :5432, BD "tienda"
cd apps/api && uv run fastapi run app/main.py --port 8000 --root-path /api
cd apps/web && pnpm build && pnpm start -p 3000   # o pnpm dev
```
- Reiniciar la web: matar el PID de `ss -ltnp | grep :3000`. **Nunca** `pkill -f "next start"` (mata la shell).
- Tras reiniciar la laptop hay que volver a levantar BD, API y web.
- Cuentas de prueba: admin `admin@pruebatelo.pe`, socia `socia@tiendademo.pe` (contraseñas en board.md / preguntar).
- Pagos: sin `MP_ACCESS_TOKEN` en `apps/api/.env`, la compra se completa con "Simular pago aprobado" en
  `/pedido/resultado`. Con credenciales de prueba de MP se paga en el sandbox (ver docs/decisiones/002-pagos.md).

## Verificar antes de dar algo por hecho
```bash
cd apps/api && uv run pytest && uv run ruff check .
cd apps/web && pnpm exec tsc --noEmit && pnpm lint && pnpm build
```
Cambios visuales (sobre todo el avatar): capturas con Playwright en /probador (frente, perfil, espalda).
Truco: poner `sessionStorage['pruebatelo.outfit']` estando en `/robots.txt` y luego ir a `/probador`.

## Mapa del código
- `apps/api` FastAPI + SQLAlchemy 2 async + Alembic (uv). Routers en `app/api/routers`, CLI en `app/cli.py`.
- `apps/web` Next.js 16 + React 19 + Tailwind 4 (pnpm). API bajo `/api` (rewrite).
- Probador: `apps/web/src/lib/avatar/` (body, fit, human, geometry, textures, details, store) +
  `components/avatar/avatar-scene.tsx` + `app/probador/probador.tsx`.

## Convenciones
- UI en español peruano, sentence case. Comentarios en español, breves.
- Respuestas al usuario: concisas, en español.
- Rostro = dato biométrico (Ley 29733): se procesa en el navegador; solo se guarda con consentimiento, nunca en `media/` pública.
- Nada se sube a GitHub sin pedirlo; si se crea repo, privado. `.env` nunca se commitea.
- Commits pequeños con mensaje en español que diga el porqué.
