from app.core.config import get_settings
from app.services import assistant


async def test_chat_without_key_offers_whatsapp(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "deepseek_api_key", "")
    r = await client.post("/chat", json={"messages": [{"role": "user", "content": "Hola"}]})
    assert r.status_code == 200 and r.json()["handoff"] is True and r.json()["whatsapp"]


async def test_chat_replies_and_detects_handoff(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "deepseek_api_key", "x")
    sent = {}

    async def fake_reply(history):
        sent["history"] = history
        if "reclamo" in history[-1]["content"]:
            return "Te paso con una persona.", True
        return "Envío gratis en Lima desde S/ 149.", False

    monkeypatch.setattr(assistant, "reply", fake_reply)
    r = await client.post("/chat", json={"messages": [{"role": "user", "content": "¿Cuánto cuesta el envío?"}]})
    assert r.json() == {"reply": "Envío gratis en Lima desde S/ 149.", "handoff": False, "whatsapp": "51901067216"}
    r = await client.post("/chat", json={"messages": [
        {"role": "user", "content": "hola"}, {"role": "assistant", "content": "¡Hola!"},
        {"role": "user", "content": "quiero hacer un reclamo"}]})
    assert r.json()["handoff"] is True and len(sent["history"]) == 3


async def test_chat_validates_input(client):
    assert (await client.post("/chat", json={"messages": []})).status_code == 422
    long = {"messages": [{"role": "user", "content": "a" * 1001}]}
    assert (await client.post("/chat", json=long)).status_code == 422
    last_bot = {"messages": [{"role": "assistant", "content": "hola"}]}
    assert (await client.post("/chat", json=last_bot)).status_code == 422


def test_prompt_uses_real_shipping_rates():
    p = assistant.system_prompt()
    s = get_settings()
    assert f"S/ {s.shipping_lima}" in p and f"S/ {s.free_shipping_lima_from}" in p and assistant.HANDOFF in p
