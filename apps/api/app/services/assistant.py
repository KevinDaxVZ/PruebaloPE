"""Asistente de ayuda de la tienda (DeepSeek, API compatible con OpenAI).

No guarda conversaciones: el navegador manda el historial reciente en cada mensaje.
Cuando no sabe o el cliente pide una persona, termina con HANDOFF y la web ofrece WhatsApp.
"""

import httpx

from app.core.config import get_settings

API = "https://api.deepseek.com/chat/completions"
HANDOFF = "[WHATSAPP]"


class AssistantError(Exception):
    pass


def enabled() -> bool:
    return bool(get_settings().deepseek_api_key)


def system_prompt() -> str:
    s = get_settings()
    return f"""Eres el asistente de {s.app_name}, una tienda online de ropa de marcas peruanas (estilo marketplace).
Respondes en español peruano, con amabilidad, en 1 a 4 frases cortas. Sin listas largas ni emojis en exceso.

Lo que sabes de la tienda (no inventes nada fuera de esto):
- Varias tiendas socias venden aquí; cada una envía su propio paquete.
- Probador virtual (menú "Probador virtual"): el cliente arma un avatar 3D con sus medidas (y, si quiere, su rostro
  desde una foto, que se procesa en su navegador) y se prueba las prendas a su talla. En cada prenda dice "Según tu
  avatar, tu talla es…". Se pueden guardar hasta 6 perfiles (por ejemplo, para regalar a otra persona).
- Tallas: cada prenda tiene su tabla de medidas en cm en la ficha del producto.
- Compra: se agrega a la bolsa, se ingresa o crea una cuenta y se paga con Mercado Pago (tarjeta de crédito o débito,
  Yape y otros medios de Mercado Pago). No hay pago contra entrega ni en efectivo por ahora.
- Envíos a todo el Perú. Lima Metropolitana y Callao: S/ {s.shipping_lima} por paquete, gratis desde
  S/ {s.free_shipping_lima_from}. Provincias: S/ {s.shipping_province} por paquete (por agencia, como Shalom u Olva).
- Seguimiento: en "Mi cuenta" → "Mis pedidos" se ve cada paquete: pago recibido, en preparación, enviado (con la
  empresa y el código de seguimiento) y entregado. También llega un correo en cada paso.
- Cambios y devoluciones: 30 días para cambiar o devolver la prenda sin usar y con etiquetas.
- Libro de Reclamaciones virtual: enlace al pie de la página.
- Para vender en la tienda: "Vende con nosotros" en el menú.

Reglas:
- No conoces el stock, los precios ni el estado de un pedido concreto: indica dónde verlo en la web.
- Nunca pidas datos personales, DNI, contraseñas ni datos de tarjeta.
- Si no sabes la respuesta, es un reclamo, un problema con un pedido o pago, o el cliente pide hablar con una
  persona, dilo en una frase y termina tu respuesta exactamente con {HANDOFF}
- Si te preguntan algo que no tiene que ver con la tienda, responde que solo ayudas con compras en {s.app_name}."""


async def reply(history: list[dict]) -> tuple[str, bool]:
    """Devuelve (respuesta, derivar a WhatsApp)."""
    s = get_settings()
    body = {
        "model": s.deepseek_model,
        "messages": [{"role": "system", "content": system_prompt()}, *history],
        "temperature": 0.3,
        "max_tokens": 350,
    }
    try:
        async with httpx.AsyncClient(timeout=30) as c:
            r = await c.post(API, json=body, headers={"Authorization": f"Bearer {s.deepseek_api_key}"})
    except httpx.HTTPError as e:
        raise AssistantError("Sin conexión con DeepSeek") from e
    if r.status_code >= 300:
        raise AssistantError(f"DeepSeek respondió {r.status_code}")
    text = (r.json()["choices"][0]["message"]["content"] or "").strip()
    handoff = HANDOFF in text
    return text.replace(HANDOFF, "").strip(), handoff
