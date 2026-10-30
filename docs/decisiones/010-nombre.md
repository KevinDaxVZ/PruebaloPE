# 010 — Nombre: PruébateloPE

- **Decisión (2026-10-29):** la marca se llama **PruébateloPE** (antes "Vestidor"; en el curso de la UTP, "Smart Dress App").
  Se escribe *PruébateloPE* en textos, `Pruébatelo` + `PE` en fucsia en el logo y `pruebatelope` / `pruebatelo` sin
  tilde en dominios y redes.
- **Por qué:** dice lo que hace la web, en peruano suena a "¡pruébatelo, pe!" (cercano, para el público de 18 a 40) y
  conecta con el titular y el botón "Pruébatelo en tu avatar". El "PE" lo hace más distintivo que la frase sola.
- **Descartados:** Vestidor (palabra común: difícil de registrar y en Google compite con muebles), Smart Dress App
  (no convenció), P'acha, Talli, Talla Justa.
- **Dominios (libres al 2026-10-29, sin comprar):** `pruebatelo.pe` (el elegido para correos: `hola@pruebatelo.pe`),
  `pruebatelo.com.pe`, `pruebatelope.pe`, `pruebatelope.com`. `pruebatelo.com` está ocupado.
- **Marca:** registrar en INDECOPI como marca mixta (nombre + logo), clase 35 (venta de ropa en línea) y revisar la 25.
- **En el código:** `apps/web/src/lib/site.ts`, `components/logo.tsx`, `app/icon.svg`, `APP_NAME`/`MAIL_FROM` de la
  API. Las claves del navegador pasaron de `vestidor.*` a `pruebatelo.*`; `lib/legacy-storage.ts` migra las antiguas.
