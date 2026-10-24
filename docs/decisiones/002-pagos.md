# 002 — Pagos: Mercado Pago, cobro centralizado, envío por zona

- **Decisión (2026-10-22):** Mercado Pago Checkout Pro (redirige a la página de MP: tarjeta, Yape…). Comisión por venta.
- **Cobro centralizado (2026-10-24):** todo el pago entra a la cuenta MP del admin; cada socia recibe su venta menos la
  comisión (liquidación manual por ahora). Descartado por ahora: split automático (cada socia vincula su MP) — más
  trabajo y con 1 socia no compensa.
- **Pedido = 1 pago, dividido en paquetes por socia:** cada socia envía el suyo y tiene su propio seguimiento.
- **Envío:** tarifa fija por paquete según zona (Lima Metropolitana y Callao / provincias). Gratis en Lima desde S/ 149
  (coincide con el banner). Valores en `SHIPPING_*` del `.env`.
- **Solo con cuenta:** el carrito funciona sin sesión, pero para pagar hay que ingresar (el seguimiento queda en «Mis pedidos»).
- **Seguridad:** precios y stock salen de la BD, nunca del navegador. El estado del pago siempre se consulta a MP
  (retorno y webhook firmado con `MP_WEBHOOK_SECRET`). Se excluyen pagos en efectivo/agente: se aprueban días después.
- **Stock:** se reserva al crear el pedido; si no se paga en 30 min, vence y se libera.
- **Pendiente:** credenciales de MP (hasta entonces, pago simulado en desarrollo), liquidaciones a socias, devoluciones,
  integración con Shalom (hoy la socia escribe el código de seguimiento a mano).
