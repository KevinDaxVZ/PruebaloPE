"""Descarga fotos de prendas con licencia libre (uso comercial) desde Wikimedia Commons.

Guarda candidatas en assets/seed/candidates/<categoria>/ (luego se curan a assets/seed/products/) y un manifest.json con autor, licencia y fuente
(la atribución es obligatoria en CC BY / CC BY-SA: se mostrará en la ficha del producto).

    python3 scripts/fetch_seed_images.py [--per-cat 24] [--out candidates]
"""

import argparse
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "assets" / "seed"
API = "https://commons.wikimedia.org/w/api.php"
UA = "PruebateloPESeed/0.1 (dev seed script; contacto: hola@pruebatelo.pe)"

# slug de categoría (ver apps/api/app/cli.py) -> búsquedas en Commons
QUERIES = {
    "hombre-polos": ['incategory:"T-shirts" white background', "plain t-shirt product", "t-shirt flat lay"],
    "hombre-camisas": ['incategory:"Shirts" white background', "button-down shirt product", "flannel shirt hanger"],
    "mujer-vestidos": ['incategory:"Dresses" white background', "dress on mannequin", "summer dress"],
    "hombre-pantalones": ['incategory:"Jeans"', "pair of jeans", "trousers white background"],
    "hombre-shorts": ['incategory:"Shorts"', "denim shorts", "board shorts"],
    "mujer-faldas": ['incategory:"Skirts"', "skirt on mannequin", "pleated skirt"],
    "hombre-casacas": ['incategory:"Jackets" white background', "denim jacket", "hoodie product"],
    "calzado-zapatillas": ["running shoe white background", "canvas sneakers", "sneakers pair"],
    "accesorios-gorras": ['incategory:"Baseball caps"', "baseball cap white background", "snapback cap"],
}

OK_LICENSES = re.compile(r"^(cc0|public domain|pd|cc by(-sa)? [0-9.]+)", re.I)
BAD_WORDS = re.compile(r"logo|icon|diagram|svg|map|painting|drawing|poster|1[89]\d\d", re.I)


def get(url: str, params: dict | None = None) -> bytes:
    if params:
        url = f"{url}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def strip_html(s: str) -> str:
    return re.sub(r"<[^>]+>", "", s or "").strip()


def search(query: str, limit: int = 30) -> list[dict]:
    data = json.loads(get(API, {
        "action": "query", "format": "json", "generator": "search", "gsrsearch": f"filetype:bitmap {query}",
        "gsrnamespace": 6, "gsrlimit": limit, "prop": "imageinfo",
        "iiprop": "url|extmetadata|mime|size", "iiurlwidth": 900,
    }))
    return list(data.get("query", {}).get("pages", {}).values())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-cat", type=int, default=8)
    ap.add_argument("--out", default="candidates", help="subcarpeta de assets/seed")
    args = ap.parse_args()
    out = SEED / args.out

    manifest_path = out / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else []
    seen = {m["source"] for m in manifest}

    for cat, queries in QUERIES.items():
        folder = out / cat
        folder.mkdir(parents=True, exist_ok=True)
        count = sum(1 for m in manifest if m["category"] == cat)
        for q in queries:
            for page in search(q):
                if count >= args.per_cat:
                    break
                info = (page.get("imageinfo") or [{}])[0]
                meta = info.get("extmetadata", {})
                lic = strip_html(meta.get("LicenseShortName", {}).get("value", ""))
                title = page["title"].removeprefix("File:")
                source = info.get("descriptionurl", "")
                if (source in seen or info.get("mime") not in ("image/jpeg", "image/png")
                        or not OK_LICENSES.match(lic) or BAD_WORDS.search(title)
                        or info.get("width", 0) < 500 or info.get("height", 0) < 500):
                    continue
                ext = ".png" if info["mime"] == "image/png" else ".jpg"
                fname = f"{cat}-{count + 1:02d}{ext}"
                try:
                    (folder / fname).write_bytes(get(info["thumburl"]))
                except Exception as e:  # noqa: BLE001
                    print("  falló", title, e)
                    continue
                manifest.append({
                    "file": f"{cat}/{fname}", "category": cat, "title": title,
                    "author": strip_html(meta.get("Artist", {}).get("value", ""))[:120] or "Desconocido",
                    "license": lic, "license_url": meta.get("LicenseUrl", {}).get("value", ""),
                    "source": source,
                })
                seen.add(source)
                count += 1
                print(f"  {fname}  [{lic}]  {title[:60]}")
                time.sleep(0.3)  # cortesía con la API
        print(f"{cat}: {count} imágenes")

    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    print(f"\nTotal: {len(manifest)} -> {manifest_path}")


if __name__ == "__main__":
    main()
