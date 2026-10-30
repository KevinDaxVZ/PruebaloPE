"""Fotos de prendas desde Pixabay (licencia Pixabay: uso comercial, sin atribución obligatoria).

Dos pasos, para no hacer descargas masivas (las reglas de la API lo prohíben):

    python3 scripts/fetch_pixabay.py search <carpeta_previews>   # miniaturas + candidates.json
    python3 scripts/fetch_pixabay.py get <carpeta_previews> hombre-polos:123,456 mujer-vestidos:789

`get` descarga en tamaño grande solo las elegidas a assets/seed/products/<categoria>/ y las
agrega a assets/seed/products/manifest.json. La key se lee de PIXABAY_KEY en el .env de la raíz.
"""

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRODUCTS = ROOT / "assets" / "seed" / "products"
UA = "PruebateloPESeed/0.1"

QUERIES = {
    "hombre-polos": ["t-shirt isolated", "folded t-shirt", "t-shirt hanger"],
    "hombre-camisas": ["shirt hanger", "dress shirt isolated", "flannel shirt"],
    "mujer-vestidos": ["dress hanger", "dress isolated", "summer dress mannequin"],
    "hombre-pantalones": ["jeans isolated", "folded jeans", "trousers isolated"],
    "hombre-shorts": ["shorts isolated", "denim shorts"],
    "mujer-faldas": ["skirt isolated", "skirt hanger"],
    "hombre-casacas": ["jacket isolated", "jacket hanger", "hoodie isolated"],
    "calzado-zapatillas": ["sneakers isolated", "sneakers white background"],
    "accesorios-gorras": ["baseball cap isolated", "cap hat white background"],
}


def api_key() -> str:
    for line in (ROOT / ".env").read_text().splitlines():
        if line.startswith("PIXABAY_KEY="):
            return line.split("=", 1)[1].strip()
    sys.exit("Falta PIXABAY_KEY en .env")


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def search(previews: Path) -> None:
    key = api_key()
    previews.mkdir(parents=True, exist_ok=True)
    candidates: dict[str, dict] = {}
    for cat, queries in QUERIES.items():
        (previews / cat).mkdir(exist_ok=True)
        for q in queries:
            params = {"key": key, "q": q, "image_type": "photo", "safesearch": "true",
                      "per_page": 20, "min_width": 900}
            data = json.loads(fetch(f"https://pixabay.com/api/?{urllib.parse.urlencode(params)}"))
            for h in data["hits"]:
                hid = str(h["id"])
                if hid in candidates:
                    continue
                candidates[hid] = {"category": cat, "id": h["id"], "tags": h["tags"], "user": h["user"],
                                   "page": h["pageURL"], "large": h["largeImageURL"]}
                (previews / cat / f"{hid}.jpg").write_bytes(fetch(h["previewURL"]))
            time.sleep(0.7)  # muy por debajo del límite de 100 req/min
        print(cat, sum(1 for c in candidates.values() if c["category"] == cat))
    (previews / "candidates.json").write_text(json.dumps(candidates, indent=2))


def get(previews: Path, picks: list[str]) -> None:
    candidates = json.loads((previews / "candidates.json").read_text())
    manifest_path = PRODUCTS / "manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else []
    have = {m["source"] for m in manifest}
    for arg in picks:
        cat, ids = arg.split(":")
        folder = PRODUCTS / cat
        folder.mkdir(parents=True, exist_ok=True)
        for hid in ids.split(","):
            c = candidates[hid]
            if c["page"] in have:
                continue
            fname = f"{cat}-px{hid}.jpg"
            (folder / fname).write_bytes(fetch(c["large"]))
            manifest.append({"file": f"{cat}/{fname}", "category": cat, "title": c["tags"],
                             "author": c["user"], "license": "Pixabay Content License",
                             "license_url": "https://pixabay.com/service/license-summary/", "source": c["page"]})
            print(" ", fname)
            time.sleep(0.3)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    print("Total en manifest:", len(manifest))


if __name__ == "__main__":
    match sys.argv[1:]:
        case ["search", folder]:
            search(Path(folder))
        case ["get", folder, *picks] if picks:
            get(Path(folder), picks)
        case _:
            sys.exit(__doc__)
