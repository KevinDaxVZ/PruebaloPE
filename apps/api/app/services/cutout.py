"""Recorte de la prenda en las fotos de producto, para usarla como textura en el probador.

- Foto con persona (modelo vistiéndola): segmentación de ropa (U²-Net cloth seg) y se toma solo la clase de
  la prenda: arriba (polos, camisas, casacas), abajo (pantalón, short, falda) o completa (vestido).
- Foto de la prenda sola, zapatillas y gorras: recorte de fondo general (IS-Net).

La persona se detecta por piel visible dentro del recorte general (manos, cuello, cara).
Los modelos (~180 MB) se descargan la primera vez a ~/.rembg.
"""

from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

from app.models import GarmentTemplate

# Clases de U²-Net cloth seg que pueden contener la prenda (una falda corta a veces sale como "completa")
CLOTH_CLASS = {
    GarmentTemplate.tshirt: ("upper",), GarmentTemplate.shirt: ("upper",), GarmentTemplate.jacket: ("upper", "full"),
    GarmentTemplate.pants: ("lower", "full"), GarmentTemplate.shorts: ("lower", "full"),
    GarmentTemplate.skirt: ("lower", "full"), GarmentTemplate.dress: ("full", "upper", "lower"),
}


@lru_cache
def _session(name: str):
    from rembg import new_session  # import diferido: onnxruntime es pesado y solo hace falta aquí

    return new_session(name)


def _skin(img: Image.Image) -> np.ndarray:
    """Píxeles con tono de piel (regla RGB clásica)."""
    a = np.asarray(img.convert("RGB")).astype(np.int16)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > 95) & (g > 40) & (b > 20) & (r > g) & (r > b) & (r - np.minimum(g, b) > 15) & (np.abs(r - g) > 15)


def _skin_fraction(img: Image.Image, mask: np.ndarray) -> float:
    """Proporción de piel dentro de la máscara."""
    inside = mask > 128
    return float((_skin(img) & inside).sum() / max(inside.sum(), 1))


def garment_mask(img: Image.Image, template: GarmentTemplate | None) -> Image.Image:
    """Máscara (L, 0–255) de la prenda en la foto."""
    img = img.convert("RGB")
    general = _session("isnet-general-use").predict(img)[0]
    classes = CLOTH_CLASS.get(template) if template else None
    g = np.asarray(general)
    # Hay persona si se ve algo de piel; si casi todo "parece piel", es la tela (rosada, beige, roja)
    skin = _skin_fraction(img, g)
    if not classes or not 0.04 < skin < 0.6:
        return general  # prenda sola (o calzado/gorra): basta quitar el fondo
    # Con persona: solo la ropa de la clase de la prenda
    masks = dict(zip(("upper", "lower", "full"), _session("u2net_cloth_seg").predict(img), strict=False))
    cloth = np.max([np.asarray(masks[c]) for c in classes if c in masks], axis=0)
    if (cloth > 128).mean() > 0.02:
        return Image.fromarray(cloth.astype(np.uint8), "L")
    # El modelo de ropa no la reconoció: recorte general sin la piel (piernas, brazos, cara)
    no_skin = np.where(_skin(img), 0, g)
    if (no_skin > 128).sum() < 0.4 * (g > 128).sum():
        return general  # quitaría casi todo: mejor el recorte general
    return Image.fromarray(no_skin.astype(np.uint8), "L")


def make_cutout(src: Path, dst: Path, template: GarmentTemplate | None) -> tuple[int, int]:
    """Guarda en `dst` (WebP con transparencia) la prenda recortada a su caja. Devuelve (ancho, alto)."""
    img = Image.open(src).convert("RGB")
    mask = garment_mask(img, template)
    out = img.copy()
    out.putalpha(mask)
    box = mask.point(lambda v: 255 if v > 128 else 0).getbbox()
    if box:
        pad = max(4, int(0.01 * max(img.size)))
        out = out.crop((max(box[0] - pad, 0), max(box[1] - pad, 0),
                        min(box[2] + pad, img.width), min(box[3] + pad, img.height)))
    dst.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst, "WEBP", quality=88, method=4)
    return out.size
