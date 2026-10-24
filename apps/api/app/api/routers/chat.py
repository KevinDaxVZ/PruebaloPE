import logging
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.api.routers.auth import limiter
from app.core.config import get_settings
from app.services import assistant

router = APIRouter(prefix="/chat", tags=["chat"])
log = logging.getLogger("tienda.chat")


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class ChatIn(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=12)  # solo lo reciente: cuesta menos y basta


class ChatOut(BaseModel):
    reply: str
    handoff: bool  # la web muestra el botón de WhatsApp
    whatsapp: str


@router.post("", response_model=ChatOut)
@limiter.limit("15/minute")
async def chat(request: Request, data: ChatIn):
    whatsapp = get_settings().whatsapp_number
    if data.messages[-1].role != "user":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "El último mensaje debe ser del cliente")
    if not assistant.enabled():
        return ChatOut(reply="Ahora mismo no puedo responder. Escríbenos por WhatsApp y te ayudamos.", handoff=True,
                       whatsapp=whatsapp)
    try:
        text, handoff = await assistant.reply([m.model_dump() for m in data.messages])
    except assistant.AssistantError:
        log.exception("Falló el asistente")  # sin el contenido: los mensajes pueden tener datos personales
        return ChatOut(reply="Tuve un problema para responder. Escríbenos por WhatsApp y te ayudamos.", handoff=True,
                       whatsapp=whatsapp)
    return ChatOut(reply=text or "¿Me lo cuentas de otra forma?", handoff=handoff, whatsapp=whatsapp)
