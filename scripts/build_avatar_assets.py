"""Genera el cuerpo humano del probador a partir de MakeHuman (malla hm08, targets y proxies: CC0).

    python3 scripts/build_avatar_assets.py <carpeta_cache>

Descarga a <carpeta_cache> lo que falte (repositorio de MakeHuman + paquete de assets del sistema)
y escribe en apps/web/public/models/human/:

  human.json   manifiesto: offsets dentro de human.bin, rulers de medidas, articulaciones, proxies
  human.bin    malla base (todas las 19158 posiciones, incluidos los helpers), triángulos del cuerpo,
               UV, etiquetas por zona, pesos del brazo, targets dispersos y proxies (cabello, ojos...)
  *.webp       texturas: detalle de piel normalizado (se tiñe con el tono elegido), cabello en gris, ojos

Las posiciones quedan en decímetros (unidad de MakeHuman); el navegador escala a la estatura real.
"""

import io
import json
import struct
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "apps" / "web" / "public" / "models" / "human"
RAW = "https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman"
PACK = "https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip"

TARGETS = []
for g in ("female", "male"):
    TARGETS += [f"macrodetails/{e}-{g}-young" for e in ("african", "asian", "caucasian")]
    TARGETS += [f"macrodetails/universal-{g}-young-{m}" for m in
                ("averagemuscle-minweight", "averagemuscle-maxweight", "minmuscle-averageweight", "maxmuscle-averageweight")]
TARGETS += [f"breast/female-young-averagemuscle-averageweight-{c}-averagefirmness" for c in ("mincup", "maxcup")]
MEASURES = ["neck-circ", "upperarm-circ", "upperarm-length", "lowerarm-length", "wrist-circ", "bust-circ",
            "underbust-circ", "waist-circ", "shoulder-dist", "hips-circ", "upperleg-height", "thigh-circ",
            "lowerleg-height", "calf-circ", "knee-circ", "ankle-circ", "napetowaist-dist", "neck-height"]
TARGETS += [f"measure/measure-{m}-{d}" for m in MEASURES for d in ("decr", "incr")]
TARGETS += ["stomach/stomach-pregnant-incr", "stomach/stomach-pregnant-decr",
            "buttocks/buttocks-volume-incr", "buttocks/buttocks-volume-decr"]

# Vértices de las cintas de medir de MakeHuman (plugins/0_modeling_a_measurement.py)
RULERS = {
    "neck": [7514, 10358, 7631, 7496, 7488, 7489, 7474, 7475, 7531, 7537, 7543, 7549, 7555, 7561, 7743, 7722, 856, 1030, 1051, 850, 844, 838, 832, 826, 820, 756, 755, 770, 769, 777, 929, 3690, 804, 800, 808, 801, 799, 803, 7513, 7515, 7521, 7514],
    "bust": [8439, 8455, 8462, 8446, 8478, 8494, 8557, 8510, 8526, 8542, 10720, 10601, 10603, 10602, 10612, 10611, 10610, 10613, 10604, 10605, 10606, 3942, 3941, 3940, 3950, 3947, 3948, 3949, 3938, 3939, 3937, 4065, 1870, 1854, 1838, 1885, 1822, 1806, 1774, 1790, 1783, 1767, 1799, 8471],
    "underbust": [10750, 10744, 10724, 10725, 10748, 10722, 10640, 10642, 10641, 10651, 10650, 10649, 10652, 10643, 10644, 10645, 10646, 10647, 10648, 3988, 3987, 3986, 3985, 3984, 3983, 3982, 3992, 3989, 3990, 3991, 3980, 3981, 3979, 4067, 4098, 4073, 4072, 4094, 4100, 4082, 4088, 4088],
    "waist": [4121, 10760, 10757, 10777, 10776, 10779, 10780, 10778, 10781, 10771, 10773, 10772, 10775, 10774, 10814, 10834, 10816, 10817, 10818, 10819, 10820, 10821, 4181, 4180, 4179, 4178, 4177, 4176, 4175, 4196, 4173, 4131, 4132, 4129, 4130, 4128, 4138, 4135, 4137, 4136, 4133, 4134, 4108, 4113, 4118, 4121],
    "hips": [4341, 10968, 10969, 10971, 10970, 10967, 10928, 10927, 10925, 10926, 10923, 10924, 10868, 10875, 10861, 10862, 4228, 4227, 4226, 4242, 4234, 4294, 4293, 4296, 4295, 4297, 4298, 4342, 4345, 4346, 4344, 4343, 4361, 4341],
    "shoulder": [7478, 8274],
    "upperarm": [8383, 8393, 8392, 8391, 8390, 8394, 8395, 8399, 10455, 10516, 8396, 8397, 8398, 8388, 8387, 8386, 10431, 8385, 8384, 8389],
    "thigh": [11071, 11080, 11081, 11086, 11076, 11077, 11074, 11075, 11072, 11073, 11069, 11070, 11087, 11085, 11084, 12994, 11083, 11082, 11079, 11071],
    "calf": [11339, 11336, 11353, 11351, 11350, 13008, 11349, 11348, 11345, 11337, 11344, 11346, 11347, 11352, 11342, 11343, 11340, 11341, 11338, 11339],
    "knee": [11223, 11230, 11232, 11233, 11238, 11228, 11229, 11226, 11227, 11224, 11225, 11221, 11222, 11239, 11237, 11236, 13002, 11235, 11234, 11223],
    "ankle": [11460, 11464, 11458, 11459, 11419, 11418, 12958, 12965, 12960, 12963, 12961, 12962, 12964, 12927, 13028, 12957, 11463, 11461, 11457, 11460],
}

JOINTS = ["upperarm01.L____head", "upperarm01.R____head", "lowerarm01.L____head", "lowerarm01.R____head",
          "wrist.L____head", "wrist.R____head", "shoulder01.L____head", "shoulder01.R____head",
          "upperleg01.L____head", "upperleg01.R____head", "lowerleg01.L____head", "lowerleg01.R____head",
          "foot.L____head", "foot.R____head", "eye.L____head", "eye.R____head", "head____head", "head____tail",
          "neck01____head", "spine01____head"]

# Proxies: nombre en el probador -> ruta dentro del paquete de assets
PROXIES = {
    "hair_short": "hair/short02/short02",
    "hair_long": "hair/long01/long01",
    "hair_bob": "hair/bob02/bob02",
    "hair_bun": "hair/ponytail01/ponytail01",
    "eyebrows": "eyebrows/eyebrow001/eyebrow001",
    "eyelashes": "eyelashes/eyelashes01/eyelashes01",
    "eyes": "eyes/high-poly/high-poly",
}
PROXY_TEX = {
    "hair_short": "hair/short02/short02_diffuse.png", "hair_long": "hair/long01/long01_diffuse.png",
    "hair_bob": "hair/bob02/bob02_diffuse.png", "hair_bun": "hair/ponytail01/ponytail01_diffuse.png",
    "eyebrows": "eyebrows/eyebrow001/eyebrow001.png", "eyelashes": "eyelashes/eyelashes01/eyelashes01.png",
    "eyes": "eyes/materials/brown_eye.png",
}
SKINS = {"female": "skins/young_caucasian_female/young_lightskinned_female_diffuse.png",
         "male": "skins/young_caucasian_male/young_lightskinned_male_diffuse.png"}

LABELS = {"torso": 0, "head": 1, "upperarm": 2, "forearm": 3, "hand": 4, "thigh": 5, "shin": 6, "foot": 7}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "PruebateloPEBuild/0.1"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def ensure_cache(cache: Path) -> None:
    core = cache / "core"
    files = ["data/3dobjs/base.obj", "data/rigs/default.mhskel", "data/rigs/default_weights.mhw"]
    files += [f"data/targets/{t}.target" for t in TARGETS]
    for f in files:
        p = core / f
        if not p.exists():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(fetch(f"{RAW}/{f}"))
            print("  ↓", f)
    pack = cache / "pack"
    needed = [f"{v}.obj" for v in PROXIES.values()] + [f"{v}.mhclo" for v in PROXIES.values()]
    needed += list(PROXY_TEX.values()) + list(SKINS.values())
    if not all((pack / n).exists() for n in needed):
        print("  ↓ paquete de assets de MakeHuman (≈280 MB, solo se extrae lo necesario)")
        with zipfile.ZipFile(io.BytesIO(fetch(PACK))) as z:
            for n in needed:
                (pack / n).parent.mkdir(parents=True, exist_ok=True)
                (pack / n).write_bytes(z.read(n))


def read_obj(path: Path, group: str | None = None):
    """Vértices, coordenadas UV y caras (lista de [(v, vt), ...]) de un .obj; opcionalmente un solo grupo."""
    vs, vts, faces, g = [], [], [], None
    for line in path.read_text().splitlines():
        if line.startswith("v "):
            vs.append([float(t) for t in line.split()[1:4]])
        elif line.startswith("vt "):
            vts.append([float(t) for t in line.split()[1:3]])
        elif line.startswith("g "):
            g = line.split()[1]
        elif line.startswith("f ") and (group is None or g == group):
            corners = []
            for t in line.split()[1:]:
                parts = t.split("/")
                corners.append((int(parts[0]) - 1, int(parts[1]) - 1 if len(parts) > 1 and parts[1] else 0))
            faces.append(corners)
    return np.array(vs, np.float32), np.array(vts, np.float32), faces


def render_mesh(faces):
    """Separa vértices en las costuras UV: devuelve (mapa render->vértice, uv índices, triángulos)."""
    key_to_idx: dict[tuple[int, int], int] = {}
    vmap, vtmap, tris = [], [], []
    for f in faces:
        ids = []
        for v, vt in f:
            k = (v, vt)
            if k not in key_to_idx:
                key_to_idx[k] = len(vmap)
                vmap.append(v)
                vtmap.append(vt)
            ids.append(key_to_idx[k])
        for i in range(1, len(ids) - 1):
            tris.append((ids[0], ids[i], ids[i + 1]))
    return np.array(vmap, np.uint32), np.array(vtmap, np.uint32), np.array(tris, np.uint32)


def read_target(path: Path):
    idx, d = [], []
    for line in path.read_text().splitlines():
        if not line or line[0] == "#":
            continue
        p = line.split()
        idx.append(int(p[0]))
        d.append([float(p[1]), float(p[2]), float(p[3])])
    return np.array(idx, np.uint16), np.array(d, np.float32)


def read_mhclo(path: Path):
    scales = {}
    refs = []
    in_verts = False
    for line in path.read_text().splitlines():
        p = line.split()
        if not p or p[0].startswith("#"):
            continue
        if p[0] in ("x_scale", "y_scale", "z_scale"):
            scales[p[0][0]] = [int(p[1]), int(p[2]), float(p[3])]
        elif p[0] == "verts":
            in_verts = True
        elif in_verts:
            if len(p) == 9:
                refs.append([int(p[0]), int(p[1]), int(p[2]), float(p[3]), float(p[4]), float(p[5]),
                             float(p[6]), float(p[7]), float(p[8])])
            elif len(p) == 1 and p[0].isdigit():
                refs.append([int(p[0]), int(p[0]), int(p[0]), 1, 0, 0, 0, 0, 0])
            elif p[0] in ("faces", "delete_verts", "weights", "texVerts", "texFaces"):
                in_verts = False
            # otras claves (material, etc.) pueden aparecer entre los vértices: se ignoran
    return scales, refs


class Bin:
    def __init__(self):
        self.buf = bytearray()

    def add(self, arr: np.ndarray) -> dict:
        while len(self.buf) % 4:
            self.buf.append(0)
        off = len(self.buf)
        self.buf += arr.tobytes()
        return {"offset": off, "length": int(arr.size), "type": str(arr.dtype)}


def tinted_texture(src: Path, dst: Path, size: int, keep_alpha: bool) -> None:
    """Textura de detalle: color / color medio * 0.5. En el navegador se multiplica por (tono elegido × 2)."""
    im = Image.open(src).convert("RGBA")
    a = np.asarray(im).astype(np.float32) / 255
    rgb, alpha = a[..., :3], a[..., 3]
    mask = alpha > 0.5 if keep_alpha else rgb.mean(-1) > 0.08  # fuera de las islas UV la piel es negra
    mean = rgb[mask].mean(0)
    if keep_alpha:  # cabello, cejas: gris (luminancia relativa) para teñir con cualquier color
        lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
        ratio = np.repeat((lum / max(float(lum[mask].mean()), 1e-3))[..., None], 3, -1)
    else:
        # Piel: se divide por el color medio local (desenfoque grande, solo dentro de las islas) para que
        # cara y cuerpo queden parejos; se conserva el detalle fino (poros, labios, uñas) y algo de variación amplia
        m = mask.astype(np.float32)
        def blur(a):  # desenfoque amplio: reducir y volver a ampliar (PIL no desenfoca imágenes float)
            im = Image.fromarray(a, "F")
            return np.asarray(im.resize((48, 48), Image.BOX).resize(im.size, Image.BICUBIC), np.float32)
        wsum = np.maximum(blur(m), 1e-3)
        local = np.stack([blur(rgb[..., k] * m) / wsum for k in range(3)], -1)
        ratio = rgb / np.maximum(local, 1e-3) * (local / mean) ** 0.25
        ratio[~mask] = 1.0
    out = np.clip(ratio * 0.5, 0, 1)
    if keep_alpha:  # bordes: los píxeles transparentes toman un tono medio oscuro (sin halos claros al filtrar)
        out[alpha < 0.6] = 0.35
    img = np.concatenate([out, alpha[..., None] if keep_alpha else np.ones_like(alpha)[..., None]], -1)
    pil = Image.fromarray((img * 255).astype(np.uint8), "RGBA").resize((size, size), Image.LANCZOS)
    if not keep_alpha:
        pil = pil.convert("RGB")
    pil.save(dst, "WEBP", quality=88, method=6)


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    cache = Path(sys.argv[1]).resolve()
    ensure_cache(cache)
    core, pack = cache / "core" / "data", cache / "pack"
    OUT.mkdir(parents=True, exist_ok=True)
    b = Bin()
    man: dict = {"unit": "dm", "license": "MakeHuman assets, CC0 1.0 (makehumancommunity.org)"}

    verts, uvs, faces = read_obj(core / "3dobjs" / "base.obj", "body")
    man["vertexCount"] = len(verts)
    man["positions"] = b.add(verts.reshape(-1))
    vmap, vtmap, tris = render_mesh(faces)
    body_n = int(max(v for f in faces for v, _ in f)) + 1
    man["bodyVertexCount"] = body_n
    man["body"] = {"map": b.add(vmap.astype(np.uint16)), "uv": b.add(uvs[vtmap].reshape(-1)),
                   "index": b.add(tris.reshape(-1).astype(np.uint16))}
    print("cuerpo:", body_n, "vértices,", len(tris), "triángulos,", len(vmap), "vértices de render")

    # Zonas y pesos del brazo a partir de los pesos de piel de MakeHuman
    weights = json.loads((core / "rigs" / "default_weights.mhw").read_text())["weights"]
    skel = json.loads((core / "rigs" / "default.mhskel").read_text())
    parents = {k: v["parent"] for k, v in skel["bones"].items()}

    def chain(bone: str) -> str:
        names = []
        while bone:
            names.append(bone)
            bone = parents.get(bone)
        n = " ".join(names)
        if any(k in n for k in ("finger", "metacarpal", "wrist")):
            return "hand"
        if "lowerarm" in n:
            return "forearm"
        if "upperarm" in n:
            return "upperarm"
        if any(k in n for k in ("foot", "toe")):
            return "foot"
        if "lowerleg" in n:
            return "shin"
        if "upperleg" in n:
            return "thigh"
        if "neck" in n or "head" in n:
            return "head"
        return "torso"

    score = np.zeros((body_n, len(LABELS)), np.float32)
    w_shoulder = np.zeros(body_n, np.float32)  # hombro (deltoides): gira a medias
    w_arm = np.zeros(body_n, np.float32)       # brazo completo (desde upperarm01)
    w_fore = np.zeros(body_n, np.float32)      # antebrazo y mano (desde lowerarm01)
    for bone, pairs in weights.items():
        lab = LABELS[chain(bone)]
        names = []
        cur = bone
        while cur:
            names.append(cur.split(".")[0])
            cur = parents.get(cur)
        for i, w in pairs:
            if i >= body_n:
                continue
            score[i, lab] += w
            if names[0] == "shoulder01":
                w_shoulder[i] += w
            if "upperarm01" in names:
                w_arm[i] += w
            if "lowerarm01" in names:
                w_fore[i] += w
    labels = score.argmax(1).astype(np.uint8)
    man["labels"] = b.add(labels)
    man["labelNames"] = list(LABELS)
    q = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)  # noqa: E731
    man["armWeights"] = {"shoulder": b.add(q(w_shoulder)), "arm": b.add(q(w_arm)), "fore": b.add(q(w_fore))}

    man["joints"] = {j: skel["joints"][j] for j in JOINTS}
    man["rulers"] = RULERS

    man["targets"] = {}
    biggest = 0.0
    for t in TARGETS:
        idx, d = read_target(core / "targets" / f"{t}.target")
        biggest = max(biggest, float(np.abs(d).max()))
        man["targets"][t.split("/")[-1]] = {"index": b.add(idx), "delta": b.add(np.round(d * 10000).astype(np.int16).reshape(-1))}
    assert biggest < 3.2, biggest  # cabe en int16 con escala 1e-4 dm
    man["deltaScale"] = 1e-4

    man["proxies"] = {}
    for name, base in PROXIES.items():
        pv, puv, pf = read_obj(pack / f"{base}.obj")
        scales, refs = read_mhclo(pack / f"{base}.mhclo")
        assert len(refs) == len(pv), (name, len(refs), len(pv))
        r = np.array(refs, np.float32)
        pmap, pvt, ptris = render_mesh(pf)
        man["proxies"][name] = {
            "count": len(refs),
            "refs": b.add(r[:, :3].astype(np.uint16).reshape(-1)),
            "weights": b.add(r[:, 3:6].reshape(-1)),
            "offsets": b.add(r[:, 6:9].reshape(-1)),
            "scale": scales,
            "map": b.add(pmap.astype(np.uint16)),
            "uv": b.add(puv[pvt].reshape(-1)),
            "index": b.add(ptris.reshape(-1).astype(np.uint32 if len(pmap) > 65535 else np.uint16)),
            "texture": f"{name}.webp",
        }
        if name == "eyes":
            # RGBA: la córnea es transparente
            Image.open(pack / PROXY_TEX[name]).convert("RGBA").resize((512, 512), Image.LANCZOS).save(
                OUT / f"{name}.webp", "WEBP", quality=90)
        else:
            tinted_texture(pack / PROXY_TEX[name], OUT / f"{name}.webp", 1024 if name.startswith("hair") else 256, True)
        print("proxy", name, len(refs), "vértices", len(ptris), "triángulos")

    for sex, p in SKINS.items():
        tinted_texture(pack / p, OUT / f"skin_{sex}.webp", 1024, False)

    (OUT / "human.bin").write_bytes(bytes(b.buf))
    (OUT / "human.json").write_text(json.dumps(man, separators=(",", ":")))
    (OUT / "LICENSE.txt").write_text(
        "Malla base, targets, pesos, cabello, cejas, pestañas, ojos y pieles: MakeHuman\n"
        "(https://www.makehumancommunity.org), publicados como CC0 1.0 Universal.\n")
    print(f"human.bin {len(b.buf) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
