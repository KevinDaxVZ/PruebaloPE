import logging
import re
from collections import deque
from datetime import UTC, datetime
from email.message import EmailMessage

import aiosmtplib

from app.core.config import get_settings

log = logging.getLogger("tienda.email")

# Bandeja local para desarrollo sin SMTP (se ve en /dev/correos del frontend)
DEV_OUTBOX: deque[dict] = deque(maxlen=50)


def _layout(title: str, body_html: str, cta_text: str, cta_url: str) -> str:
    return f"""<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:12px;padding:32px">
<tr><td><h1 style="margin:0 0 16px;font-size:22px;color:#111">{title}</h1>
<div style="font-size:15px;line-height:1.6;color:#333">{body_html}</div>
<p style="margin:28px 0"><a href="{cta_url}" style="background:#111;color:#fff;text-decoration:none;
padding:12px 22px;border-radius:8px;font-weight:bold">{cta_text}</a></p>
<p style="font-size:12px;color:#888">Si el botón no funciona copia este enlace:<br>{cta_url}</p>
</td></tr></table></td></tr></table></body></html>"""


async def send_email(to: str, subject: str, html: str, text: str) -> None:
    settings = get_settings()
    if not settings.smtp_host:
        log.warning("EMAIL (sin SMTP) a=%s asunto=%s\n%s", to, subject, text)
        link = re.search(r"https?://\S+", text)
        DEV_OUTBOX.appendleft({"to": to, "subject": subject, "text": text,
                               "link": link.group(0) if link else None,
                               "sent_at": datetime.now(UTC).isoformat()})
        return
    msg = EmailMessage()
    msg["From"] = settings.mail_from
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    await aiosmtplib.send(
        msg,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_user or None,
        password=settings.smtp_password or None,
        start_tls=settings.smtp_tls,
    )


async def send_verification_email(to: str, name: str, token: str) -> None:
    url = f"{get_settings().frontend_url}/verificar-correo?token={token}"
    await send_email(
        to,
        "Confirma tu correo",
        _layout(f"¡Hola {name}!", "Gracias por registrarte. Confirma tu correo para activar tu cuenta.",
                "Confirmar correo", url),
        f"Hola {name}, confirma tu correo: {url}",
    )


async def send_reset_email(to: str, name: str, token: str) -> None:
    url = f"{get_settings().frontend_url}/restablecer-clave?token={token}"
    await send_email(
        to,
        "Restablece tu contraseña",
        _layout("Restablecer contraseña",
                f"Hola {name}, recibimos una solicitud para cambiar tu contraseña. "
                "Si no fuiste tú, ignora este correo.", "Cambiar contraseña", url),
        f"Hola {name}, cambia tu contraseña aquí: {url}",
    )


async def send_partner_invite(to: str, name: str, business: str, token: str) -> None:
    url = f"{get_settings().frontend_url}/restablecer-clave?token={token}&invitacion=1"
    await send_email(
        to,
        "Te damos la bienvenida como socio",
        _layout(f"Bienvenido, {name}",
                f"<b>{business}</b> ya es socio de nuestra tienda. Crea tu contraseña para "
                "empezar a publicar tus prendas.", "Crear contraseña", url),
        f"Hola {name}, crea tu contraseña de socio: {url}",
    )
