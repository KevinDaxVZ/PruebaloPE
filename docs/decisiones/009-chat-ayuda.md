# 009 — Chat de ayuda con IA + WhatsApp

- **Decisión (2026-10-24):** burbuja de ayuda en toda la web. Responde con DeepSeek (`deepseek-chat`, API compatible
  con OpenAI) usando solo los datos de la tienda que están en el prompt (`app/services/assistant.py`): probador, tallas,
  pago con Mercado Pago, envíos y tarifas reales (salen de settings), seguimiento, cambios (30 días), Libro de Reclamaciones.
- **Derivación:** si no sabe, es un reclamo/problema con un pedido o el cliente pide una persona, la respuesta termina
  en `[WHATSAPP]` y la web muestra "Hablar con una persona por WhatsApp" (wa.me con la consulta ya escrita).
- **Por qué API y no modelo local:** un modelo en el VPS sin GPU tardaría minutos y dejaría sin RAM a la tienda.
- **Privacidad:** no se guardan conversaciones (el navegador manda las últimas 10). Se avisa "no escribas datos
  personales". Límite 15 mensajes/min por IP. Pendiente: mencionar en la política de privacidad que el chat usa
  un proveedor externo (DeepSeek, fuera del Perú).
- **Pendiente:** Telegram (falta el usuario), poner la key real solo en el `.env` del servidor.
