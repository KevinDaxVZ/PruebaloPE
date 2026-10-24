// Textura de piel del cuerpo realista: detalle de MakeHuman (poros, labios, uñas) normalizado a 0.5,
// que el material multiplica por (tono × 2). Si hay foto, el rostro se proyecta de frente sobre la cara.
import * as THREE from "three";
import type { Sex } from "./body";
import { BASE_URL, jointOf, LABEL, type HumanAssets, type Shape } from "./human";
import { FACE_CROP } from "./textures";

const SIZE = 1024;

const images = new Map<string, Promise<HTMLImageElement>>();
function loadImage(src: string) {
  let p = images.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Dibuja el triángulo (s0,s1,s2) de la imagen sobre (d0,d1,d2) del lienzo con una transformación afín. */
function drawTriangle(ctx: CanvasRenderingContext2D, img: CanvasImageSource, s: number[][], d: number[][]) {
  const [[x0, y0], [x1, y1], [x2, y2]] = s;
  const [[u0, v0], [u1, v1], [u2, v2]] = d;
  const den = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (Math.abs(den) < 1e-6) return;
  const a = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / den;
  const b = ((u2 - u0) * (x1 - x0) - (u1 - u0) * (x2 - x0)) / den;
  const c = ((v1 - v0) * (y2 - y0) - (v2 - v0) * (y1 - y0)) / den;
  const e = ((v2 - v0) * (x1 - x0) - (v1 - v0) * (x2 - x0)) / den;
  ctx.save();
  // Se agranda un poco el triángulo de destino para que no queden rendijas entre vecinos
  const cx = (u0 + u1 + u2) / 3, cy = (v0 + v1 + v2) / 3, g = 1.04;
  ctx.beginPath();
  ctx.moveTo(cx + (u0 - cx) * g, cy + (v0 - cy) * g);
  ctx.lineTo(cx + (u1 - cx) * g, cy + (v1 - cy) * g);
  ctx.lineTo(cx + (u2 - cx) * g, cy + (v2 - cy) * g);
  ctx.closePath();
  ctx.clip();
  ctx.setTransform(a, c, b, e, u0 - a * x0 - b * y0, v0 - c * x0 - e * y0);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/** Textura de piel (lienzo) con el rostro de la foto incorporado. */
export async function skinTexture(A: HumanAssets, shape: Shape, normals: Float32Array, sex: Sex, skin: string, face: string | null) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(await loadImage(`${BASE_URL}skin_${sex}.webp`), 0, 0, SIZE, SIZE);

  if (face) {
    const photo = await loadImage(face);
    const warp = document.createElement("canvas");
    warp.width = warp.height = SIZE;
    const w = warp.getContext("2d", { willReadFrequently: true })!;
    const p = shape.pos;
    const eL = jointOf(A, p, "eye.L____head"), eR = jointOf(A, p, "eye.R____head");
    const eyeDist = Math.abs(eL.x - eR.x), eyeY = (eL.y + eR.y) / 2;
    const { eyeX, eyeY: cropEyeY, eyeDist: cropDist } = FACE_CROP;
    // Proyección frontal: x,y del modelo -> píxel del recorte (la derecha del modelo es la izquierda de la foto)
    const toPhoto = (v: number) => [eyeX - (p[v * 3] / eyeDist) * cropDist, cropEyeY - ((p[v * 3 + 1] - eyeY) / eyeDist) * cropDist];
    const { bodyIndex: bi, bodyMap: map, bodyUv: uv } = A;
    for (let f = 0; f < bi.length; f += 3) {
      const r = [bi[f], bi[f + 1], bi[f + 2]];
      const v = r.map((k) => map[k]);
      if (!v.every((k) => A.labels[k] === LABEL.head && normals[k * 3 + 2] > 0.15)) continue;
      const src = v.map(toPhoto);
      if (src.every(([x, y]) => x < 0 || x > FACE_CROP.w || y < 0 || y > FACE_CROP.h)) continue;
      const dst = r.map((k) => [uv[k * 2] * SIZE, (1 - uv[k * 2 + 1]) * SIZE]);
      drawTriangle(w, photo, src, dst);
    }
    // Mezcla: la foto se guarda relativa al tono (el material vuelve a multiplicar por tono × 2).
    // El contraste se suaviza (exponente < 1): la foto ya trae sombras y la escena agrega las suyas.
    const tone = new THREE.Color(skin); // lineal
    const base = ctx.getImageData(0, 0, SIZE, SIZE);
    const ph = w.getImageData(0, 0, SIZE, SIZE).data;
    const out = base.data;
    const t = [tone.r, tone.g, tone.b].map((c) => Math.max(c, 0.02));
    for (let i = 0; i < out.length; i += 4) {
      const a = ph[i + 3] / 255;
      if (a === 0) continue;
      for (let k = 0; k < 3; k++) {
        const val = Math.min(1, 0.5 * (toLinear(ph[i + k] / 255) / t[k]) ** 0.7) * 255;
        out[i + k] = out[i + k] * (1 - a) + val * a;
      }
    }
    ctx.putImageData(base, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace; // valores de detalle, no colores
  tex.flipY = true;
  tex.anisotropy = 4;
  return tex;
}

/** Textura de un proxy (cabello, cejas, ojos), cacheada. */
const proxyTextures = new Map<string, THREE.Texture>();
export function proxyTexture(file: string, color: boolean): THREE.Texture {
  let t = proxyTextures.get(file);
  if (!t) {
    t = new THREE.TextureLoader().load(`${BASE_URL}${file}`);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    proxyTextures.set(file, t);
  }
  return t;
}
