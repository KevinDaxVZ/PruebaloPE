# Plan — Tienda de ropa marketplace con probador virtual (avatar)

## Contexto
Proyecto nuevo (carpeta `TIENDA_ROPAS` vacía). Marketplace de ropa estilo Falabella para uso real en Perú:
- **Admin** (tú): gestiona socios, categorías, comisiones, pedidos.
- **Socios**: suben prendas (fotos, tallas, tabla de medidas, stock, precio), ven sus ventas y liquidaciones.
- **Clientes**: registro por correo (verificación), carrito, compra, suscripción a newsletters.
- **Diferencial**: avatar 3D personalizable (contextura + rostro desde foto) que se prueba las prendas y se puede girar (frente/perfil/espalda).

Decisiones tomadas: avatar **híbrido 3D + IA**, pagos **Mercado Pago**, modelo **comisión por venta**, stack **Next.js + FastAPI**. Todo en un solo servidor Linux al inicio (Docker Compose).

## Arquitectura
```
Nginx/Caddy (HTTPS, caché estáticos)
 ├─ web      Next.js 15 (App Router, SSR/ISR, Tailwind, shadcn/ui, React Three Fiber)
 ├─ api      FastAPI (SQLAlchemy 2 + Alembic, Pydantic, JWT + refresh cookies)
 ├─ worker   Celery/ARQ (emails, procesar imágenes, IA rostro, try-on)
 ├─ postgres 16
 ├─ redis    (caché, colas, sesiones de carrito)
 └─ minio    (S3 local para imágenes; luego se migra a S3/R2 sin cambiar código)
```
Estructura de repo (monorepo):
```
TIENDA_ROPAS/
  apps/web/        Next.js
  apps/api/        FastAPI (app/models, app/routers, app/services, app/workers)
  apps/ai/         servicio IA (rostro→textura, try-on fase 2)
  assets/avatar/   modelo base .glb + plantillas de prendas por categoría
  infra/           docker-compose.yml, nginx, scripts deploy
  .agent_workspace/ (para dev-team)
```

## Modelo de datos (núcleo)
`users` (rol: admin|partner|customer, email_verified, marketing_opt_in) · `partners` (razón social, RUC, % comisión, datos bancarios, estado) · `categories` (árbol; incluye `garment_template`: polo, camisa, pantalón, short, falda, casaca, gorra, zapatillas) · `products` · `product_variants` (talla, color, stock, SKU) · `size_charts` (medidas por talla: pecho, cintura, cadera, largo, tiro, contorno cabeza) · `product_images` · `carts`/`cart_items` · `orders`/`order_items` (por socio) · `payments` (Mercado Pago) · `payouts` (liquidaciones a socios) · `avatars` (medidas, tono piel, cabello, `face_texture_url`) · `email_subscriptions` · `reviews` · `complaints` (Libro de Reclamaciones).

## Probador virtual (el diferencial)
**Fase A — Avatar 3D (en navegador, sin costo de servidor)**
- Modelo base humano `.glb` (hombre/mujer) con **morph targets** (altura, peso, pecho, cintura, cadera, hombros, largo de piernas). Fuente: MakeHuman/MPFB2 en Blender (licencia CC0 para exportados).
- El cliente define medidas en cm o elige contextura → se mapean a los pesos de los morphs.
- **Rostro**: el cliente sube una selfie → el worker usa MediaPipe Face Mesh para detectar puntos → genera textura UV del rostro y la proyecta en la cabeza del avatar (v2: reconstrucción 3D con DECA/EMOCA en GPU).
- **Prendas**: cada categoría tiene una malla plantilla 3D ajustada al cuerpo base (polo, pantalón, short, gorra, etc.). La foto frontal y trasera que sube el socio se usa como textura (quitando el fondo con `rembg`). La talla escalada sale de `size_charts` comparada con las medidas del avatar → indicador "te queda ajustado / justo / holgado" y la prenda se ajusta.
- Visor con React Three Fiber + OrbitControls: giro 360°, botones Frente/Perfil/Espalda, combinar prendas (arriba + abajo + gorra).

**Fase B — "Vista realista" con IA (después del lanzamiento)**
- Try-on 2D con CatVTON/IDM-VTON (foto del cliente + prenda → imagen realista frontal).
- Se ejecuta en un worker con GPU (tu RTX 4060 sirve para desarrollo; en producción usar una API como FASHN/Replicate o un GPU on-demand, porque un VPS normal no tiene GPU).

## Fases de desarrollo
1. **Base**: monorepo, Docker Compose, Postgres, auth (registro + verificación por correo, login, recuperar contraseña, roles), layout tipo Falabella (header con buscador, mega-menú de categorías, banners).
2. **Catálogo**: CRUD de productos para socios, aprobación por el admin, listado con filtros (talla, color, precio, marca), búsqueda (Postgres full-text; Meilisearch más adelante), ficha de producto, optimización de imágenes (WebP + `next/image`).
3. **Compra**: carrito (invitado + usuario), checkout, Mercado Pago (Checkout Pro + webhooks), pedidos divididos por socio, cálculo de comisión, emails transaccionales.
4. **Paneles**: admin (socios, comisiones, pedidos, liquidaciones, reportes) y socio (productos, stock, ventas, saldo).
5. **Avatar 3D**: creador de avatar, rostro desde foto, plantillas de prendas, probador en la ficha de producto.
6. **Marketing**: newsletter/preferencias de correo (Brevo o Resend + SMTP), wishlist, reseñas, SEO (sitemap, OG, schema.org Product).
7. **Producción**: deploy en VPS, HTTPS, backups de Postgres, monitoreo.
8. **Fase B IA** try-on realista.

## Recomendaciones clave
- **Legal Perú**: Libro de Reclamaciones virtual (obligatorio, INDECOPI); Ley 29733 de datos personales: la foto del rostro es dato biométrico, así que pide consentimiento explícito, deja borrarla y no la compartas. Términos para socios. Facturación electrónica SUNAT (vía un OSE/PSE como Nubefact) cuando vendas.
- **Seguridad**: hash Argon2, rate limiting, validación de las imágenes subidas, CSRF/CORS, webhooks firmados de Mercado Pago, nunca guardar datos de tarjeta.
- **Servidor inicial**: VPS de 4 vCPU / 8 GB RAM / 160 GB SSD (Hetzner, Contabo o DigitalOcean) alcanza para todo excepto la IA de la Fase B. Dominio + Cloudflare (CDN y DNS gratis).
- **Rendimiento**: ISR en catálogo, imágenes en CDN, avatar `.glb` comprimido con Draco/Meshopt (< 3 MB), lazy-load del visor 3D.
- **Equipo**: este proyecto encaja con `dev-team` (Arquitecto, Backend y Frontend) usando `.agent_workspace/`.

## Primer entregable (lo que haré al aprobar)
Fase 1 completa: monorepo, `infra/docker-compose.yml`, API FastAPI con auth y roles, migraciones, Next.js con home estilo Falabella, login y registro funcionando, y `.agent_workspace/arch.md` con esta arquitectura.

## Verificación
- `docker compose up` levanta todos los servicios; `pytest` en `apps/api`; `npm run build && npm run lint` en `apps/web`.
- Flujo manual con Playwright: registro → email de verificación (Mailpit local) → login → navegar a la home.
- En las fases siguientes: compra en el sandbox de Mercado Pago con webhook, y el visor del avatar girando con una prenda de prueba.
