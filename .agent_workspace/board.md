# Board

## Estado (2026-10-22)
- [x] Fase 1: base, auth, roles, home, panel admin de socios
- [~] Fase 2: catálogo. HECHO: modelos, API /products (filtros+facetas), páginas /c, /p, /buscar, home con rails, seed demo. FALTA: panel del socio para subir prendas, aprobación del admin, subida de imágenes
- [ ] Fase 3: carrito, checkout, Mercado Pago, pedidos por socio, comisiones
- [ ] Fase 4: paneles admin/socio completos, liquidaciones
- [x] Fase 5 (v1): maniquí 3D procedural con medidas reales, prendas generadas por talla con textura de la foto, rostro con MediaPipe en el navegador, calce y talla recomendada. Pendiente v2: cuerpo realista (MakeHuman)
- [ ] Fase 6: newsletter, wishlist, reseñas, SEO
- [ ] Fase 7: deploy VPS
- [ ] Fase 8: try-on IA realista

## Convenciones
- API bajo /api (Next rewrites en dev, Caddy en prod). Auth por cookies httpOnly (access 15 min + refresh rotativo).
- Next.js 16 con cacheComponents: leer node_modules/next/dist/docs antes de usar APIs nuevas.
- Textos de la UI en español peruano, sentence case.

## Fotos de prueba (assets/seed/products)
- 85 fotos en 9 categorías, curadas a mano. `manifest.json` = autor, licencia, fuente de cada una.
- 61 de Pixabay (`scripts/fetch_pixabay.py`, key en `.env` → PIXABAY_KEY) + 24 de Wikimedia Commons (`scripts/fetch_seed_images.py`; CC BY/BY-SA exigen mostrar crédito).
- Útiles para el probador (vista de espalda): casacas px3740363, casacas-19/20, polos px2557448, px2411736.

## Datos de prueba
- Un solo socio por ahora (el cliente empezará con una dueña de tienda): Tienda Demo <socia@tiendademo.pe> / Socio12345
- `uv run python -m app.cli seed-demo` crea el socio + 84 productos desde assets/seed/products (idempotente)
- Imágenes en apps/api/media/products (WebP), servidas en /api/media/…

## Probador (apps/web/src/lib/avatar, components/avatar, app/probador)
- body.ts: medidas + estimación por altura/peso/contextura. fit.ts: calce y talla recomendada por tipo de prenda.
- Cuerpo realista: malla MakeHuman hm08 (CC0) en public/models/human (human.bin/json + texturas), generada con
  `python3 scripts/build_avatar_assets.py <cache>` (descarga sola lo que falte). human.ts mezcla targets de sexo/etnia/peso
  y ajusta busto, cintura, cadera, hombros y entrepierna con los targets de medida (secante, ±0,3 cm); luego baja los brazos.
- geometry.ts: prendas como tubos por secciones exactas del cuerpo (corte de triángulos + envolvente convexa), agrandadas
  al contorno de la talla. Capas: lo de encima envuelve perneras y contornos de lo de abajo.
- skin.ts: detalle de piel normalizado × tono; la foto del rostro (recorte con ojos fijos, FACE_CROP) se pinta por
  triángulos en la UV de la cara. Cabello/cejas/pestañas/ojos son proxies MakeHuman ajustados a la malla.
- textures.ts: tela desde la foto del producto (frente/espalda + parche de tela), rostro con MediaPipe (wasm y modelo servidos desde /public).
- Rostro = dato biométrico: se procesa en el navegador; solo se guarda con consentimiento (API /avatar/me/face, carpeta private/, no pública).
- Sin sesión: avatar y outfit en localStorage. Con sesión: /avatar/me.

## Analítica (Ley 29733)
- Aviso de cookies (components/analytics/consent-banner.tsx): cookie `pruebatelo_consent` = all | essential; se reabre desde el pie.
- Eventos propios: lib/analytics.ts → POST /api/events en lote (sendBeacon). Sin consentimiento: sin visitor/session/user.
  Eventos: page_view, product_view, search, tryon_open, tryon_add (+ signup, login; add_to_cart/purchase cuando exista el carrito).
- GA4 y Clarity solo con consentimiento: NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_CLARITY_ID (build args). Search Console: GOOGLE_SITE_VERIFICATION.
- Panel: /admin/analitica (GET /admin/analytics?days=). Retención: `python -m app.cli purge-events` (13 meses, cron mensual).

## Recortes de prendas y calce (oct 2026)
- `uv run python -m app.cli process-cutouts [--redo]`: rembg (isnet-general-use + u2net_cloth_seg, ~4 s/foto) → media/products/cutouts,
  `ProductImage.cutout_url`. Con persona (piel 4–60 %): solo la clase de la prenda; prenda sola/calzado/gorra: sin fondo. El probador usa el recorte.
- fit.ts: holgura de pecho 10 ± 8 (slim ~9, regular ~16), largo desde el HPS (`hpsHeight`, DRAPE 3 cm), etiqueta "bien de ancho, pero largo".
- Body.belly (abdomen) en web, API y BD; human.ts lo ajusta con stomach-pregnant. Polos comparan su cintura con el abdomen.

## 2026-10-23 — Textura de prendas en el probador (tela, no foto)
- Ya no se pega la foto entera sobre el 3D (se deformaba: modelo, pliegues, prendas dobladas). `garmentTexture` (web/lib/avatar/textures.ts) toma una muestra de tela representativa del recorte (sin fondo ni piel), le quita la luz de la foto y la hace repetible sin costuras.
- Lisas (por defecto): color típico de la muestra + grano del tejido. Estampadas (nombre con multicolor/estampado/cuadros/rayas/floral…): se conserva el dibujo. Regla en `PATTERNED` (avatar-scene.tsx); el panel de socia podría tener un campo "estampado" más adelante.
- UV de `loft` en metros (desde el centro del frente): tela a escala real en tronco, mangas y piernas; escala de la muestra = fracción del largo de la prenda en la foto.
- Capas: `draped()` evita el escalón de una casaca sobre falda con vuelo; faldas/vestidos pasan de ceñido a suelto en ±4 cm alrededor de la cadera.

## 2026-10-23 — Perfiles de avatar + fix "Ampliar"
- API: `/avatar/me` → `/avatars` (GET lista, POST crea —máx. 6—, PUT/DELETE `/{id}`, `/{id}/face`). `Avatar.name` (default "Yo"), sin unique en user_id (migración 0548707a56a3). Perfil ajeno = 404; borrar perfil borra su rostro.
- Web: `lib/avatar/store.ts` maneja perfiles (cuenta o localStorage `pruebatelo.avatars`, activo en `pruebatelo.avatar.active`, rostro local por perfil). Migra el avatar único antiguo a "Yo".
- Probador: barra "Perfiles" (cambiar, nuevo, renombrar, eliminar); al cambiar se guarda el perfil actual. Ficha de producto: "Talla recomendada para [perfil]".
- Fix: tras "Ampliar" la grilla quedaba con el ancho del canvas → `minmax(0,…)` + `min-w-0`.

## 2026-10-23 — Diseño de prendas en el probador 3D
- Zapatilla: `shoeGeometry` ahora es una horma paramétrica (puntera redonda, cuello al tobillo, suela 2,6 cm que sobresale con banda oscura, cordonera, cordones, talonera). Capellada con el color de la variante (salvo estampadas).
- Detalles por tipo de prenda: `lib/avatar/details.ts` dibuja en una capa transparente (UV en metros) cuellos, botoneras, cierres, solapas, bolsillos, canesú, pretinas con pasadores, bragueta, bolsillos traseros, pliegues, puños y pespuntes (mostaza en denim). Se elige por tipo y nombre (camisa, chompa, denim, blazer, plisada/tableada…).
- Fix: `draped()` solo hasta 12 cm sobre la cintura (antes hacía embudo en el cuello de casacas sobre polos); la prenda de arriba se abre desde media altura cintura-pecho (sin escalón sobre faldas con vuelo).

## 2026-10-24 — Compra: bolsa, checkout con Mercado Pago y seguimiento
- API: modelos `Order` (1 pago) → `Package` (1 por socia, con estado y seguimiento) → `OrderItem` (copia del producto) + `OrderEvent` (línea de tiempo) + `Address` (última dirección). Migración b1da0555f223.
- `app/services/orders.py`: zona/envío, reserva y liberación de stock, vencimiento (30 min), `apply_payment` idempotente. `app/services/payments.py`: REST de MP (preferencia, consulta de pago, firma del webhook).
- Rutas: `POST /orders`, `GET /orders[/{code}]`, `POST /orders/{code}/confirm`, `POST /payments/webhook`, `GET|POST /partner/orders`, `GET /admin/orders`, `POST /dev/orders/{code}/pay` (pago simulado sin credenciales).
- Web: `lib/cart.ts` (localStorage + contador), `/carrito`, `/checkout`, `/pedido/resultado`, `/cuenta/pedidos[/code]` (línea de tiempo), `/socio` + `/socio/pedidos` (preparar, enviar con Shalom/Olva + código, entregado), `/admin/pedidos`.
- Correos: pago recibido (cliente), pedido nuevo (socia), en camino con código (cliente).
- Visto una vez y no reproducible (4 intentos): React #130 en producción al pasar de cerrar sesión → login de socia → /socio/pedidos. Si vuelve, mirar en `pnpm dev`.

## 2026-10-24 — Chat de ayuda (DeepSeek) + WhatsApp
- API `POST /chat` (`app/api/routers/chat.py`, `app/services/assistant.py`): sin estado, 15/min por IP, deriva con `[WHATSAPP]`. Sin `DEEPSEEK_API_KEY` responde ofreciendo WhatsApp.
- Web `components/chat/chat-widget.tsx` en el layout: sugerencias, Esc cierra, link wa.me con la consulta. Número en `WHATSAPP_NUMBER` (API) y `SITE.whatsapp`.
- Bug encontrado y corregido: `useEffect(() => el.scrollIntoView())` devolvía una promesa en Chrome nuevo → React lo trataba como cleanup ("destroy is not a function") y tumbaba la página. Regla: efectos siempre con llaves `{ ... }` salvo que devuelvan una función.
- CatVTON (prueba local, fuera del repo, `~/ia/catvton`): ~33 s/imagen y 4,3 GB VRAM en la RTX 4060. Ver resumen en docs/decisiones/003-avatar.md.

## 2026-10-24 — Estilo de cada vestido + comprar desde el probador
- `Product.style` (JSON, migración 3a430a428f9f): `sleeves` straps|tank|sleeveless|short|long, `neckline` round|v|collar, `slit`, `fabric` satin. Los 6 vestidos demo lo tienen en `STYLES` (seed_demo.py); el panel de socia todavía no lo edita.
- `garmentCut` (details.ts) arma un alphaMap del torso: escote V/redondo, tirantes que suben a |x| fijo hasta pasar el hombro (medido sobre la malla con `reachU`), sisas de vestido sin mangas y abertura de la falda. `dressDetails` pespuntea esos bordes; `collar` = camisero con botonera. Satén: color liso con roughness 0.36 (muestrear la foto copiaba los pliegues).
- Probador: por prenda "Agregar talla X a la bolsa" → "En tu bolsa · Ir a pagar"; "Agregar todo y pagar" si hay más de una; tallas agotadas tachadas. Ficha: si la talla recomendada está agotada lo dice en vez de "Elegirla".
- Fix (pedido del usuario): en el probador las tallas agotadas ya no se eligen (deshabilitadas); si la guardada o la recomendada está agotada se usa la recomendada entre las disponibles (`pickSize`). La bolsa no duplica: si la talla ya está, no suma; si hay otra talla de la misma prenda pregunta "Cambiar a talla X" / "Llevar las dos"; "Agregar todo y pagar" solo agrega lo que falta (y cambia la talla si difiere) y pasa a "Ir a pagar".

## 2026-10-24 — Mi probador, recomendaciones, página de tienda y extras
- **Mi probador** (`lib/closet.ts`, localStorage `pruebatelo.closet`, máx. 30): gancho en cada tarjeta probable (`ClosetIconButton`, fuera del `<Link>`), botón en la ficha y contador en el header. En /probador, franja "Tu probador" bajo el avatar: tocar = ponerse/quitarse; lo que entra por `?probar=` o un link compartido también se guarda.
- **Recomendaciones**: API `GET /recommendations?slugs=` → complements (otros slots que no chocan, misma sección + calzado/accesorios, intercalado por tipo), similar (misma categoría por cercanía de precio; si faltan, mismo slot de la sección), store (de la socia, sin repetir). Filas en la ficha (`Rail`) y en el probador (`TryRow`, tocar = probárselo).
- **Tienda**: `GET /partners/{slug}` (solo datos públicos) y `GET /products?store=` (facetas solo de esa socia). Página `/tienda/[slug]`; links desde la ficha, "Más de…" y la bolsa (`CartItem.store`).
- **Tu talla en tarjetas**: `ProductCard` trae `template` y `sizes` (stock sumado + medidas). `MySize` + `useActiveBody` (una consulta compartida, TTL 60 s). Solo con avatar guardado. Pendiente: filtro "Solo mi talla" (necesita el calce en el servidor para paginar bien).
- **Avísame si vuelve**: `StockAlert` (sin cuenta), `POST /stock-alerts` (409 si hay stock, idempotente). `notify_restocked` manda "Volvió tu talla" y **borra** el aviso; corre al liberar stock y con `python -m app.cli stock-alerts` (cron / tras reponer; el panel de socia deberá llamarlo).
- **Vistos recientemente** (`lib/recent.ts`): fila en el inicio y en la ficha.
- **Compartir outfit**: `?outfit=slug:talla,…` (solo prendas), `navigator.share` o WhatsApp/copiar.
- Eventos nuevos: `closet_add`, `share_outfit`, `stock_alert` (API y GA4).

## Nombre: PruébateloPE (2026-10-29)
- Marca nueva en toda la web y la API (`SITE.name`, logo `Pruébatelo` + `PE` fucsia, `app/icon.svg`, `APP_NAME`,
  `MAIL_FROM`, encabezado de los correos, descriptor de Mercado Pago `PRUEBATELOPE`). Correo `hola@pruebatelo.pe`.
- Claves del navegador `vestidor.*` → `pruebatelo.*` y cookie `pruebatelo_consent`; `lib/legacy-storage.ts` (script en
  `<head>`) migra lo guardado con el nombre anterior.
- Cuentas de prueba movidas a `@pruebatelo.pe` (misma contraseña). Motivo y dominios: docs/decisiones/010-nombre.md.

## Modo accesible (2026-10-29)
- Nació en el clon del curso UTP (`~/Desktop/UTP/.../APF3/pruebatelo-apf3`, rama `apf3-accesibilidad`, RF12–RF14 del
  Perfil 3) y el 30-oct se trajo a la tienda con `git pull --ff-only`.
- Panel **Accesibilidad** (`components/a11y-panel.tsx`, `<dialog>` modal: atrapa el foco, Esc cierra): texto
  normal/grande/muy grande (font-size del `<html>`), botones de mínimo 44 px, contraste alto y reducir animaciones.
  Se abre desde el ícono del header (en celular desde el menú de categorías) y el pie de página.
- `lib/a11y.ts` guarda `pruebatelo.a11y` y pone `data-texto|controles|contraste|movimiento` en `<html>`;
  `lib/a11y-script.ts` hace lo mismo en `<head>` antes de pintar (archivo sin React porque lo importa el layout del servidor).
  Estilos al final de `globals.css`. Sin nada activado la web se ve igual (comparado píxel a píxel en celular).
- "Saltar al contenido" (primer Tab) → `<main id="contenido">`. En el probador el avatar toma foco y las flechas ← → lo giran.
- Probado con Playwright: con solo teclado, ficha del polo → talla M (23 Tab) → "Agregar a la bolsa" (28 Tab) → agregado.

## Moda adaptable (2026-10-30)
- `ProductAdaptive` (tabla `product_adaptive`, migración 16817f3acabb): claves de `ADAPTIVE_FEATURES` (models/product.py)
  — cierre magnético, velcro, sin botones, apertura lateral, una mano, cintura elástica, corte para estar sentado, sin
  bolsillos traseros, costuras planas, abertura amplia. `Product.adaptive` (propiedad) lee/escribe la lista en ese orden.
- API: `GET /products?adaptive=…` (cualquiera de las elegidas), `adaptable=true` (solo moda adaptable), faceta `adaptive`;
  `adaptive` en tarjeta y ficha. Etiquetas en la web: `lib/adaptive.ts` (mismas claves y orden).
- Web: filtro "Moda adaptable", insignia en la tarjeta, sección en la ficha con qué significa cada una, página
  `/moda-adaptable` y enlace en el menú. Demo: 10 prendas marcadas en `ADAPTIVE` (seed_demo.py). Pendiente: que la
  socia las marque al subir la prenda (panel de socia).

## Lectura por voz (2026-10-30)
- `components/speak-button.tsx`: `SpeakButton` usa `speechSynthesis` del navegador (voz es-PE → es-419/es-US → es-*,
  gratis y sin servidor; no se muestra si no hay soporte) y `spokenPrice` ("69 soles con 90").
  `describeFit` (lib/avatar/fit.ts) arma la frase del ajuste por zona.
- Ficha: lee nombre, precio y la talla según el avatar (o invita a crearlo). Probador: "Escuchar cómo te queda" por prenda.
  El panel de Accesibilidad lo menciona. Idea que salió del intercambio con el grupo Diabetes Control (APF3).

## Avatar en silla de ruedas (2026-10-30)
- `Avatar.seated` (migración dc9052ad6856) y `Body.seated`: interruptor "Uso silla de ruedas" en Mi cuerpo; se guarda
  con el perfil (cuenta o navegador).
- `lib/avatar/seated.ts`: dobla cadera y rodillas 90° girando alrededor de ejes paralelos a x que pasan por las
  articulaciones (`upperleg01`/`lowerleg01`), con transición suave. Como solo depende de (y, z) sirve igual para el
  cuerpo, pelo/ojos, ropa, mangas (vía `armFrame`) y zapatillas. La ropa y sus detalles se arman de pie (los detalles
  miden filas por altura) y después se doblan. Al pantalón/short se le cierra la entrepierna (sentado queda de frente).
  `seatFor` mide el cuerpo sentado y da las medidas de la silla; todo baja para que los pies queden en el apoyapiés.
- `components/avatar/wheelchair.tsx`: silla manual a la medida (ruedas de 60 cm con aro fucsia, ruedas delanteras,
  cojín, respaldo, manijas y apoyapiés). Encuadre más bajo (~76 % de la estatura).
- Probador: con el modo activo, cada prenda muestra "En la silla de ruedas" (`seatedTips` en lib/adaptive.ts: tiro
  atrás, basta que sube ~5 cm, bolsillos traseros, largo en el regazo, falda que sube, qué la hace fácil de poner)
  y la voz lo lee.
- Conocido (ya pasaba de pie): las zapatillas dan un aviso de THREE "radius is NaN" en consola; se ven bien.

## Preferencia de calce (2026-12-10)
- `Avatar.fit_pref` (migración 7c1e4b9a2d53) y `Body.fit_pref`: "ajustado" | "regular" | "holgado", regular por defecto.
  En Mi cuerpo: "¿Cómo te gusta que te quede la ropa?". Se guarda con el perfil (cuenta o navegador).
- `lib/avatar/fit.ts`: `recommendSize` mueve la holgura ideal según la preferencia (−0,5 / 0 / +0,75 tolerancias);
  nunca recomienda una talla que no entra. Con preferencia ajustada, "Ajustado" deja de ser aviso. No aplica a
  zapatillas ni gorras. `prefNote` da el motivo ("porque te gusta la ropa holgada") para el probador, la ficha y la voz.
- Sale de la RSL del curso (Dik et al., 2023: la holgura preferida varía entre personas). Es el RF25 del informe final.
  Pendientes de la misma revisión: guía ilustrada para medirse (RF26) e indicar qué tan segura es la talla (RF27).
