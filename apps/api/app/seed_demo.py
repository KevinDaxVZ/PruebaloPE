"""Catálogo de demostración: socios de prueba + productos hechos con las fotos de assets/seed/products.

uv run python -m app.cli seed-demo
Es idempotente: si un producto o socio ya existe, lo salta.
"""

import colorsys
import hashlib
import json
import os
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from PIL import Image
from sqlalchemy import select

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import (
    Category,
    ImageView,
    Partner,
    Product,
    ProductImage,
    ProductStatus,
    ProductVariant,
    Role,
    User,
)

# En Docker solo está apps/api: las fotos se montan aparte y se indican con SEED_DIR
SEED = (Path(os.environ["SEED_DIR"]) if "SEED_DIR" in os.environ
        else Path(__file__).resolve().parents[3] / "assets" / "seed" / "products")
DEMO_PASSWORD = "Socio12345"

# Cómo es cada prenda en su foto (lo que el nombre no dice), para dibujarla igual en el probador
STYLES = {
    "px7000906": {"sleeves": "straps", "neckline": "v", "fabric": "satin"},  # vestido negro de tirantes
    "px1373891": {"sleeves": "tank", "neckline": "round", "slit": True},  # vestido largo blanco
    "px3212283": {"sleeves": "tank", "neckline": "round"},
    "px1200115": {"sleeves": "sleeveless", "neckline": "round"},
    "px2644398": {"sleeves": "long", "neckline": "collar"},  # vestido camisero
    "px5660012": {"sleeves": "straps", "neckline": "v", "fabric": "satin", "slit": True},  # satén con abertura
}

# Moda adaptable de prueba (ver ADAPTIVE_FEATURES): unas cuantas prendas para que el filtro y la insignia se vean.
# Son datos de demostración, como el resto del catálogo; en producción los marca la socia al subir la prenda.
ADAPTIVE = {
    "px2585321": ["magnetic", "one_hand"],  # camisa clásica blanca
    "px2359612": ["magnetic", "one_hand"],  # casaca clásica celeste
    "px1236732": ["no_buttons", "flat_seams"],  # polera deportiva
    "px1278404": ["no_buttons", "flat_seams"],  # polo pima blanco
    "px2394718": ["elastic_waist", "seated_cut", "no_back_pockets"],  # pantalón chino beige
    "px2354910": ["elastic_waist", "seated_cut", "no_back_pockets"],  # pantalón chino negro
    "px2354907": ["elastic_waist", "side_opening"],  # pantalón recto gris
    "px3212283": ["no_buttons", "side_opening"],  # vestido de verano blanco
    "px958805": ["velcro", "wide_opening"],  # zapatillas deportivas azules
    "calzado-zapatillas-22": ["wide_opening"],  # zapatillas running blancas
}

# Socio simulado: una dueña de tienda de ropa con todo el catálogo de prueba
PARTNER = {"business_name": "Tienda Demo", "slug": "tienda-demo", "contact": "Dueña de prueba",
           "email": "socia@tiendademo.pe", "ruc": "20612345671", "commission_rate": Decimal("15")}

# Fotos de mujer guardadas en carpetas "hombre-*" (se buscaron por tipo de prenda, no por género)
WOMEN = {"px2411736", "px2405034", "px2405037", "px2354907", "px2354910", "px1838144", "px2405061",
         "px2359612", "px3740363", "px5185570", "px3083463", "hombre-casacas-21"}
BACK_VIEWS = {"px3740363", "px2557448", "px2411736", "hombre-casacas-20"}
SWEATERS = {"px1852113", "px1852114", "px1852115"}
# Fotos que son la misma prenda: la segunda se agrega como imagen extra de la primera
SAME_PRODUCT = {"hombre-casacas-20": "hombre-casacas-19"}

# kind -> (nombre, género gramatical, plural, adjetivos, rango de precio, tallas, material, descripción)
KINDS = {
    "polo": ("Polo", "m", False, ["básico", "clásico", "oversize", "de algodón pima", "urbano"],
             (39.9, 79.9), "top", "100% algodón pima peruano",
             "Polo de corte regular, cuello redondo y tela suave que no pierde la forma con el lavado."),
    "chompa": ("Chompa", "f", False, ["de alpaca", "tejida de alpaca", "de baby alpaca"], (189.9, 289.9), "top",
               "70% baby alpaca, 30% seda", "Chompa tejida en el Cusco con fibra de alpaca: abriga sin pesar."),
    "camisa": ("Camisa", "f", False, ["slim fit", "clásica", "de vestir", "casual"], (89.9, 139.9), "top",
               "100% algodón", "Camisa de manga larga con botones, ideal para la oficina o una salida."),
    "vestido": ("Vestido", "m", False, ["midi", "de verano", "de fiesta", "largo", "casual"], (99.9, 219.9),
                "dress", "Viscosa y poliéster", "Vestido de caída suave con forro interior."),
    "pantalon": ("Pantalón", "m", False, ["slim", "recto", "jogger", "chino"], (99.9, 159.9), "bottom",
                 "Algodón con 2% de elastano", "Pantalón cómodo de tiro medio, con bolsillos funcionales."),
    "jean": ("Jean", "m", False, ["skinny", "recto", "mom fit", "slim"], (119.9, 179.9), "bottom",
             "Denim 98% algodón, 2% elastano", "Jean de denim con elastano: se adapta al cuerpo y dura."),
    "short": ("Short", "m", False, ["de playa", "denim", "cargo", "casual"], (49.9, 99.9), "short",
              "Algodón y poliéster de secado rápido", "Short fresco para el verano limeño."),
    "falda": ("Falda", "f", False, ["midi", "plisada", "larga", "corta", "tableada"], (69.9, 139.9), "skirt",
              "Poliéster y viscosa", "Falda con pretina elástica y forro, fácil de combinar."),
    "casaca": ("Casaca", "f", False, ["denim", "urbana", "clásica", "de cuero sintético"], (149.9, 299.9), "top",
               "Denim y algodón", "Casaca de temporada con bolsillos y cierre resistente."),
    "polera": ("Polera", "f", False, ["con capucha", "urbana", "deportiva"], (109.9, 169.9), "top",
               "Algodón franela perchado", "Polera abrigadora con capucha y bolsillo canguro."),
    "blazer": ("Blazer", "m", False, ["clásico", "slim fit", "de vestir"], (219.9, 349.9), "top",
               "Poliéster y viscosa", "Blazer de corte moderno con forro interior."),
    "zapatilla": ("Zapatillas", "f", True, ["urbanas", "running", "de lona", "deportivas", "clásicas"],
                  (149.9, 349.9), "shoe", "Capellada textil, suela de caucho",
                  "Zapatillas livianas con plantilla acolchada para usar todo el día."),
    "gorra": ("Gorra", "f", False, ["clásica", "trucker", "urbana", "deportiva"], (39.9, 79.9), "cap",
              "Algodón con visera rígida", "Gorra con ajuste posterior regulable."),
    "sombrero": ("Sombrero", "m", False, ["de fiesta", "fedora"], (49.9, 89.9), "cap",
                 "Poliéster con lentejuelas", "Sombrero fedora para darle color a tu look."),
}

# Nombre de color: (m, f, m plural, f plural, hex)
COLORS = {
    "Negro": ("negro", "negra", "negros", "negras", "#1f1f1f"),
    "Blanco": ("blanco", "blanca", "blancos", "blancas", "#f5f5f2"),
    "Gris": ("gris", "gris", "grises", "grises", "#8c8c8c"),
    "Azul": ("azul", "azul", "azules", "azules", "#2f4a7a"),
    "Celeste": ("celeste", "celeste", "celestes", "celestes", "#7fb2d9"),
    "Rojo": ("rojo", "roja", "rojos", "rojas", "#c62828"),
    "Rosado": ("rosado", "rosada", "rosados", "rosadas", "#e98aa7"),
    "Morado": ("morado", "morada", "morados", "moradas", "#6a3d8f"),
    "Verde": ("verde", "verde", "verdes", "verdes", "#3f7d4e"),
    "Amarillo": ("amarillo", "amarilla", "amarillos", "amarillas", "#f2c230"),
    "Naranja": ("naranja", "naranja", "naranjas", "naranjas", "#ef7d22"),
    "Beige": ("beige", "beige", "beige", "beige", "#d8c3a0"),
    "Marrón": ("marrón", "marrón", "marrones", "marrones", "#6d4c3d"),
    "Multicolor": ("multicolor", "multicolor", "multicolores", "multicolores", "#b56cc4"),
}

# Correcciones donde el color detectado no es el de la prenda (revisadas a mano)
COLOR_OVERRIDES = {
    "px775217": "Multicolor", "px1433925": "Multicolor", "calzado-zapatillas-11": "Multicolor",
    "calzado-zapatillas-13": "Celeste", "calzado-zapatillas-10": "Morado", "calzado-zapatillas-04": "Gris",
    "px2557448": "Blanco", "px1278404": "Blanco", "px9611374": "Blanco", "px1886013": "Blanco",
    "px3212283": "Blanco", "px1373891": "Blanco", "px2585321": "Blanco", "px5185571": "Blanco",
    "px1868990": "Celeste", "px4862980": "Rosado", "px2394718": "Beige", "px2354907": "Gris",
    "px1842328": "Verde", "px2768263": "Verde", "px2768218": "Rojo", "px3083463": "Amarillo",
    "px5185570": "Gris", "px3740363": "Negro", "px1236732": "Gris", "px1160204": "Marrón",
    "hombre-casacas-21": "Beige", "mujer-faldas-04": "Beige", "mujer-faldas-12": "Verde",
    "hombre-shorts-17": "Beige", "hombre-shorts-18": "Amarillo", "px785990": "Celeste",
    "px2405061": "Celeste", "px1838144": "Azul", "px2405034": "Celeste", "px2405037": "Celeste",
    "px8936": "Gris", "px19075": "Marrón", "px2373506": "Gris", "px2605648": "Negro",
    "accesorios-gorras-11": "Morado", "calzado-zapatillas-07": "Azul", "calzado-zapatillas-22": "Blanco",
    "hombre-casacas-24": "Azul", "hombre-pantalones-20": "Negro", "px166852": "Multicolor",
    "px1200115": "Rojo", "px1852113": "Marrón", "px1852114": "Verde", "px1852115": "Marrón",
    "px2359612": "Celeste", "px2561703": "Negro", "px2685231": "Azul", "px2991514": "Negro",
    "px7000906": "Negro",
}

SIZES = {
    "top": [("S", {"pecho": 96, "largo": 68, "hombros": 43}), ("M", {"pecho": 102, "largo": 70, "hombros": 45}),
            ("L", {"pecho": 108, "largo": 72, "hombros": 47}), ("XL", {"pecho": 114, "largo": 74, "hombros": 49})],
    "dress": [("XS", {"busto": 82, "cintura": 64, "cadera": 90, "largo": 110}),
              ("S", {"busto": 86, "cintura": 68, "cadera": 94, "largo": 111}),
              ("M", {"busto": 90, "cintura": 72, "cadera": 98, "largo": 112}),
              ("L", {"busto": 96, "cintura": 78, "cadera": 104, "largo": 113})],
    "bottom": [(s, {"cintura": c, "cadera": c + 22, "largo": 102, "tiro": 26})
               for s, c in [("28", 72), ("30", 77), ("32", 82), ("34", 87), ("36", 92)]],
    "short": [(s, {"cintura": c, "cadera": c + 22, "largo": 46}) for s, c in
              [("S", 74), ("M", 80), ("L", 86), ("XL", 92)]],
    "skirt": [(s, {"cintura": c, "cadera": c + 26}) for s, c in [("XS", 62), ("S", 66), ("M", 70), ("L", 76)]],
    "shoe": [(str(n), {"largo_pie": round(23.5 + (n - 37) * 0.67, 1)}) for n in range(37, 44)],
    "cap": [("Única", {"contorno_cabeza_min": 55, "contorno_cabeza_max": 60})],
}


def _h(*parts: str) -> int:
    return int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:8], 16)


def _key(file: str) -> str:
    stem = Path(file).stem  # p. ej. hombre-polos-px1886001 o hombre-casacas-19
    return stem.rsplit("-", 1)[1] if "-px" in stem else stem


def kind_for(category: str, key: str) -> str:
    if key in SWEATERS:
        return "chompa"
    if key == "px3039194":
        return "sombrero"
    if key == "px1236732":
        return "polera"
    if key in {"px2561703", "px2991514"}:
        return "blazer"
    return {
        "hombre-polos": "polo", "hombre-camisas": "camisa", "mujer-vestidos": "vestido",
        "hombre-pantalones": "pantalon", "hombre-shorts": "short", "mujer-faldas": "falda",
        "hombre-casacas": "casaca", "calzado-zapatillas": "zapatilla", "accesorios-gorras": "gorra",
    }[category]


def target_category(category: str, key: str, kind: str) -> str:
    if key in WOMEN:
        return {"hombre-polos": "mujer-polos-blusas", "hombre-pantalones": "mujer-pantalones",
                "hombre-shorts": "mujer-shorts", "hombre-casacas": "mujer-casacas"}[category]
    return category


def dominant_color(img: Image.Image) -> str:
    """Color de la prenda: ignora el fondo (esquinas) y los tonos piel."""
    small = img.convert("RGB").resize((80, 80))
    w, h = small.size
    corners = [small.getpixel(p) for p in [(1, 1), (w - 2, 1), (1, h - 2), (w - 2, h - 2)]]
    bg = tuple(sum(c[i] for c in corners) / 4 for i in range(3))
    center = small.crop((w // 5, h // 6, w - w // 5, h - h // 6)).quantize(colors=6).convert("RGB")
    counts: dict[tuple, int] = {}
    for px in center.getdata():
        counts[px] = counts.get(px, 0) + 1
    for rgb, _ in sorted(counts.items(), key=lambda kv: -kv[1]):
        if sum(abs(rgb[i] - bg[i]) for i in range(3)) < 60:
            continue  # fondo
        r, g, b = rgb
        hue, light, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if 0.02 < hue < 0.11 and 0.3 < light < 0.8 and 0.2 < sat < 0.7 and r > g > b:
            continue  # piel
        return name_color(hue, light, sat)
    return "Gris"


def name_color(h: float, l: float, s: float) -> str:  # noqa: E741
    if l < 0.18:
        return "Negro"
    if l > 0.85 and s < 0.5:
        return "Blanco"
    if s < 0.15:
        return "Gris" if l < 0.75 else "Blanco"
    deg = h * 360
    if deg < 15 or deg >= 340:
        return "Rosado" if l > 0.65 else "Rojo"
    if deg < 40:
        return "Marrón" if l < 0.45 else ("Beige" if s < 0.45 else "Naranja")
    if deg < 65:
        return "Beige" if s < 0.4 else "Amarillo"
    if deg < 170:
        return "Verde"
    if deg < 200:
        return "Celeste"
    if deg < 255:
        return "Celeste" if l > 0.6 else "Azul"
    if deg < 300:
        return "Morado"
    return "Rosado"


def save_webp(src: Path, slug: str, suffix: str = "") -> tuple[str, int, int, Image.Image]:
    img = Image.open(src)
    img.thumbnail((1400, 1400))
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")
    out_dir = Path(get_settings().media_dir) / "products"
    out_dir.mkdir(parents=True, exist_ok=True)
    name = f"{slug}{suffix}.webp"
    img.save(out_dir / name, "WEBP", quality=82, method=6)
    return f"{get_settings().media_url}/products/{name}", img.width, img.height, img


def price_for(kind: str, key: str) -> tuple[Decimal, Decimal | None]:
    lo, hi = KINDS[kind][4]
    steps = int((hi - lo) // 10)
    price = Decimal(str(lo)) + 10 * (_h(key, "p") % (steps + 1))
    compare = None
    if _h(key, "d") % 100 < 35:  # ~35% de productos en oferta
        pct = Decimal([20, 25, 30, 40][_h(key, "pct") % 4]) / 100
        compare = (price / (1 - pct)).quantize(Decimal("1")) - Decimal("0.10")
    return price, compare


async def seed_demo() -> None:
    manifest = json.loads((SEED / "manifest.json").read_text())
    async with SessionLocal() as db:
        cats = {c.slug: c for c in await db.scalars(select(Category))}
        if not cats:
            raise SystemExit("Primero corre: python -m app.cli seed-categories")

        partner = await db.scalar(select(Partner).where(Partner.slug == PARTNER["slug"]))
        if not partner:
            user = User(email=PARTNER["email"], full_name=PARTNER["contact"], role=Role.partner,
                        email_verified=True, password_hash=hash_password(DEMO_PASSWORD))
            partner = Partner(user=user, business_name=PARTNER["business_name"], slug=PARTNER["slug"],
                              ruc=PARTNER["ruc"], commission_rate=PARTNER["commission_rate"])
            db.add(partner)
            await db.flush()
            print(f"Socio creado: {PARTNER['business_name']} <{PARTNER['email']}> / {DEMO_PASSWORD}")

        products_by_key: dict[str, Product] = {}
        now = datetime.now(UTC)
        created = 0
        for i, item in enumerate(manifest):
            key = _key(item["file"])
            src = SEED / item["file"]
            kind = kind_for(item["category"], key)
            credit = {"credit_author": item["author"][:160], "credit_license": item["license"][:80],
                      "credit_url": item["source"]}

            if key in SAME_PRODUCT:  # imagen extra (p. ej. espalda) de un producto ya creado
                parent = products_by_key.get(SAME_PRODUCT[key])
                if parent and not any(im.url.endswith(f"{parent.slug}-2.webp") for im in parent.images):
                    url, w, h, _ = save_webp(src, parent.slug, "-2")
                    parent.images.append(ProductImage(url=url, width=w, height=h, position=1,
                                                      view=ImageView.back, alt=f"{parent.name}, espalda", **credit))
                continue

            img = Image.open(src)
            color = COLOR_OVERRIDES.get(key) or dominant_color(img)
            label, gender, plural, adjs, *_ = KINDS[kind]
            if kind == "pantalon" and color in {"Azul", "Celeste"}:
                kind = "jean"
                label, gender, plural, adjs, *_ = KINDS[kind]
            m, f, mp, fp, hexcode = COLORS[color]
            color_word = {(False, "m"): m, (False, "f"): f, (True, "m"): mp, (True, "f"): fp}[(plural, gender)]
            name = f"{label} {adjs[_h(key, 'a') % len(adjs)]} {color_word}"
            slug = f"{name}-{key}".lower().replace(" ", "-").replace("ó", "o").replace("é", "e") \
                .replace("í", "i").replace("á", "a").replace("ú", "u").replace("ñ", "n")

            existing = await db.scalar(select(Product).where(Product.slug == slug))
            if existing:
                products_by_key[key] = existing
                await db.refresh(existing, ["images", "adaptive_rows"])
                if existing.style is None and key in STYLES:
                    existing.style = STYLES[key]
                if not existing.adaptive_rows and key in ADAPTIVE:
                    existing.adaptive = ADAPTIVE[key]
                continue

            price, compare = price_for(kind, key)
            cat_slug = target_category(item["category"], key, kind)

            product = Product(
                partner=partner, category_id=cats[cat_slug].id, name=name, slug=slug,
                description=KINDS[kind][7], material=KINDS[kind][6], price=price, compare_at_price=compare,
                status=ProductStatus.approved, style=STYLES.get(key),
            )
            product.adaptive = ADAPTIVE.get(key, [])
            # Las fotos de Pixabay (más limpias) quedan como "Novedades"; las de Wikimedia, más antiguas
            older = timedelta() if item["license"].startswith("Pixabay") else timedelta(days=60)
            age = timedelta(hours=i * 7) + older
            product.created_at = now - age
            url, w, h, _ = save_webp(src, slug)
            view = ImageView.back if key in BACK_VIEWS else ImageView.front
            product.images.append(ProductImage(url=url, width=w, height=h, position=0, view=view,
                                               alt=name, **credit))
            for pos, (size, measures) in enumerate(SIZES[KINDS[kind][5]]):
                stock = _h(key, size) % 16
                product.variants.append(ProductVariant(
                    sku=f"{partner.slug[:3].upper()}-{_h(slug) % 100000:05d}-{size}",
                    size=size, color_name=color, color_hex=hexcode,
                    stock=0 if stock < 2 else stock, position=pos, measurements=measures,
                ))
            db.add(product)
            products_by_key[key] = product
            created += 1
        await db.commit()
    print(f"Productos creados: {created}")
