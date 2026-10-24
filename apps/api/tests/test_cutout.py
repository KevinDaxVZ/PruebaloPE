import numpy as np
import pytest
from PIL import Image

from app.models import GarmentTemplate
from app.services import cutout

W, H = 60, 80
SKIN, BLUE = (210, 160, 130), (30, 50, 120)


def block(y0: int, y1: int) -> Image.Image:
    m = np.zeros((H, W), np.uint8)
    m[y0:y1, 10:50] = 255
    return Image.fromarray(m, "L")


class FakeSession:
    def __init__(self, masks):
        self.masks = masks

    def predict(self, img):
        return self.masks


@pytest.fixture
def sessions(monkeypatch):
    general = block(0, 80)  # toda la figura (persona o prenda)
    cloth = [block(20, 50), block(50, 80), block(0, 0)]  # arriba, abajo, completa

    def fake(name):
        return FakeSession([general] if name == "isnet-general-use" else cloth)

    monkeypatch.setattr(cutout, "_session", fake)
    return general, cloth


def photo(face: bool) -> Image.Image:
    a = np.full((H, W, 3), 255, np.uint8)
    a[:, 10:50] = BLUE
    if face:
        a[0:20, 10:50] = SKIN  # cabeza y cuello de la modelo
    return Image.fromarray(a)


def test_flat_garment_uses_background_removal(sessions):
    general, _ = sessions
    mask = cutout.garment_mask(photo(face=False), GarmentTemplate.tshirt)
    assert np.array_equal(np.asarray(mask), np.asarray(general))


def test_model_photo_keeps_only_the_garment_class(sessions):
    _, cloth = sessions
    top = cutout.garment_mask(photo(face=True), GarmentTemplate.shirt)
    bottom = cutout.garment_mask(photo(face=True), GarmentTemplate.pants)
    assert np.array_equal(np.asarray(top), np.asarray(cloth[0]))
    assert np.array_equal(np.asarray(bottom), np.asarray(cloth[1]))  # "abajo" (la clase "completa" está vacía)


def test_skin_colored_fabric_is_not_a_person(sessions):
    general, _ = sessions
    a = np.full((H, W, 3), 255, np.uint8)
    a[:, 10:50] = SKIN  # polo rosado: casi todo "parece piel"
    mask = cutout.garment_mask(Image.fromarray(a), GarmentTemplate.tshirt)
    assert np.array_equal(np.asarray(mask), np.asarray(general))


def test_make_cutout_crops_to_the_garment(sessions, tmp_path):
    src, dst = tmp_path / "foto.png", tmp_path / "out" / "recorte.webp"
    photo(face=True).save(src)
    w, h = cutout.make_cutout(src, dst, GarmentTemplate.shirt)
    assert dst.exists() and h < H  # recortado a la camisa (filas 20–50 + margen)
    assert Image.open(dst).mode == "RGBA"
