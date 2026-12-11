import io

import pytest
from PIL import Image

from tests.test_auth import PASSWORD, register, token_from

AVATAR = {"sex": "female", "height": 160, "weight": 58, "chest": 88, "waist": 70, "hip": 98, "shoulder": 38,
          "inseam": 72, "head": 55, "foot": 23.5, "skin": "#c68863", "hair_color": "#2b1d16", "hair_style": "long"}


@pytest.fixture(autouse=True)
def private_tmp(tmp_path, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "private_dir", str(tmp_path))


async def login(client, outbox, email="ana@mail.com"):
    await register(client, email)
    await client.post("/auth/verify-email", json={"token": token_from(outbox)})
    await client.post("/auth/login", json={"email": email, "password": PASSWORD})


def png_bytes(size=(64, 80)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGBA", size, (200, 150, 120, 255)).save(buf, "PNG")
    return buf.getvalue()


async def test_avatar_requires_login(client):
    assert (await client.get("/avatars")).status_code == 401
    assert (await client.post("/avatars", json=AVATAR)).status_code == 401


async def test_save_and_update_avatar(client, outbox):
    await login(client, outbox)
    assert (await client.get("/avatars")).json() == []
    r = await client.post("/avatars", json=AVATAR)
    assert r.status_code == 201 and r.json()["has_face"] is False and r.json()["name"] == "Yo"
    aid = r.json()["id"]
    assert r.json()["seated"] is False  # por defecto, de pie
    r = await client.put(f"/avatars/{aid}", json={**AVATAR, "waist": 74, "seated": True})
    assert r.json()["waist"] == 74 and r.json()["seated"] is True
    # preferencia de calce: regular por defecto; se guarda; un valor desconocido se rechaza
    assert r.json()["fit_pref"] == "regular"
    r = await client.put(f"/avatars/{aid}", json={**AVATAR, "fit_pref": "holgado"})
    assert r.json()["fit_pref"] == "holgado"
    assert (await client.put(f"/avatars/{aid}", json={**AVATAR, "fit_pref": "enorme"})).status_code == 422
    assert (await client.put(f"/avatars/{aid}", json={**AVATAR, "height": 20})).status_code == 422
    assert (await client.put(f"/avatars/{aid}", json={**AVATAR, "skin": "red"})).status_code == 422
    assert (await client.put(f"/avatars/{aid}", json={**AVATAR, "name": "   "})).status_code == 422


async def test_several_profiles_per_user(client, outbox):
    await login(client, outbox)
    yo = (await client.post("/avatars", json=AVATAR)).json()
    juan = (await client.post("/avatars", json={**AVATAR, "name": "  Juan ", "sex": "male", "height": 175})).json()
    assert juan["name"] == "Juan"
    r = await client.get("/avatars")
    assert [a["name"] for a in r.json()] == ["Yo", "Juan"]
    assert r.json()[0]["id"] == yo["id"]

    # el rostro es de cada perfil
    files = {"file": ("cara.png", png_bytes(), "image/png")}
    assert (await client.put(f"/avatars/{juan['id']}/face", files=files)).status_code == 200
    assert (await client.get(f"/avatars/{yo['id']}/face")).status_code == 404
    assert (await client.get(f"/avatars/{juan['id']}/face")).status_code == 200

    # límite de perfiles
    for i in range(4):
        assert (await client.post("/avatars", json={**AVATAR, "name": f"P{i}"})).status_code == 201
    assert (await client.post("/avatars", json={**AVATAR, "name": "Otro"})).status_code == 409

    # otra persona no puede ver ni tocar estos perfiles
    client.cookies.clear()
    await login(client, outbox, "otra@mail.com")
    assert (await client.get("/avatars")).json() == []
    assert (await client.put(f"/avatars/{yo['id']}", json=AVATAR)).status_code == 404
    assert (await client.delete(f"/avatars/{yo['id']}")).status_code == 404
    assert (await client.get(f"/avatars/{juan['id']}/face")).status_code == 404


async def test_delete_profile_removes_its_face(client, outbox, tmp_path):
    await login(client, outbox)
    aid = (await client.post("/avatars", json=AVATAR)).json()["id"]
    files = {"file": ("cara.png", png_bytes(), "image/png")}
    await client.put(f"/avatars/{aid}/face", files=files)
    assert len(list((tmp_path / "faces").iterdir())) == 1
    assert (await client.delete(f"/avatars/{aid}")).status_code == 200
    assert (await client.get("/avatars")).json() == []
    assert list((tmp_path / "faces").iterdir()) == []


async def test_face_upload_is_private_and_deletable(client, outbox, tmp_path):
    await login(client, outbox)
    files = {"file": ("cara.png", png_bytes(), "image/png")}
    assert (await client.put("/avatars/999/face", files=files)).status_code == 404  # perfil inexistente
    aid = (await client.post("/avatars", json=AVATAR)).json()["id"]
    assert (await client.put(f"/avatars/{aid}/face", files=files)).status_code == 200
    assert (await client.get("/avatars")).json()[0]["has_face"] is True
    r = await client.get(f"/avatars/{aid}/face")
    assert r.status_code == 200 and r.headers["cache-control"] == "private, no-store"
    assert len(list((tmp_path / "faces").iterdir())) == 1
    # reemplazar el rostro no deja archivos huérfanos
    await client.put(f"/avatars/{aid}/face", files=files)
    assert len(list((tmp_path / "faces").iterdir())) == 1

    assert (await client.delete(f"/avatars/{aid}/face")).status_code == 200
    assert (await client.get(f"/avatars/{aid}/face")).status_code == 404
    assert list((tmp_path / "faces").iterdir()) == []


async def test_face_rejects_non_images(client, outbox):
    await login(client, outbox)
    aid = (await client.post("/avatars", json=AVATAR)).json()["id"]
    r = await client.put(f"/avatars/{aid}/face", files={"file": ("x.png", b"<script>", "image/png")})
    assert r.status_code == 400
