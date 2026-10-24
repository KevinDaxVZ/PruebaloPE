// Texturas del probador, generadas en el navegador:
// - prendas: muestra de tela de la foto del producto (sin fondo, piel ni luces), repetida a escala real
// - rostro: detección con MediaPipe y recorte ovalado. La foto nunca sale del dispositivo.
import * as THREE from "three";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
    img.src = src;
  });
}

/**
 * Fondo de la foto: relleno desde los bordes que avanza mientras el color cambie poco entre vecinos.
 * Así sigue degradados y viñetas del estudio, pero se detiene en el borde de la prenda.
 */
function backgroundMask(d: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const bg = new Uint8Array(w * h);
  const queue: number[] = [];
  const push = (i: number) => { if (!bg[i]) { bg[i] = 1; queue.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % w, y = (i / w) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
      if (j < 0 || bg[j]) continue;
      const a = i * 4, b = j * 4;
      const transparent = d[b + 3] < 30;
      const diff = Math.abs(d[a] - d[b]) + Math.abs(d[a + 1] - d[b + 1]) + Math.abs(d[a + 2] - d[b + 2]);
      if (transparent || diff < 16) push(j);
    }
  }
  return bg;
}

const isSkin = (d: Uint8ClampedArray, p: number) => {
  const r = d[p], g = d[p + 1], b = d[p + 2];
  return r > 95 && g > 40 && b > 20 && r > g && g > b && r - b > 30 && r - g > 12 && r - g < 70;
};

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s[s.length >> 1] ?? 0;
};

/**
 * Muestra de tela de la foto: el cuadrado de la prenda (sin fondo ni piel) que mejor la representa.
 * Se compara cada candidato con el color y la textura típicos de toda la prenda, así se evitan
 * logos, estampados sueltos, sombras fuertes y zonas de otra prenda.
 * Devuelve el cuadrado en píxeles de la foto y qué fracción es del lado mayor de la prenda.
 */
function fabricSample(img: HTMLImageElement) {
  const S = 160;
  const scale = S / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const bg = backgroundMask(d, w, h);
  const good = new Uint8Array(w * h);
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  const all: number[][] = [[], [], []];
  for (let i = 0; i < w * h; i++) {
    if (bg[i] || isSkin(d, i * 4)) continue;
    good[i] = 1;
    const x = i % w, y = (i / w) | 0;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    for (let k = 0; k < 3; k++) all[k].push(d[i * 4 + k]);
  }
  if (all[0].length < 50) return null;
  const typical = all.map(median);
  const side = Math.max(x1 - x0, y1 - y0) + 1;

  // Prendas angostas (pantalones de frente, mangas): se prueban cuadrados cada vez más chicos
  for (const div of [5, 7, 10, 14]) {
    const P = Math.max(4, Math.round(side / div));
    const Q = Math.round(P * 1.25); // la muestra lleva un borde extra para empalmar (ver seamless)
    const cands: { x: number; y: number; mean: number[]; std: number }[] = [];
    for (let y = y0; y + Q <= y1 + 1; y += Math.max(1, P >> 2)) {
      for (let x = x0; x + Q <= x1 + 1; x += Math.max(1, P >> 2)) {
        const sum = [0, 0, 0];
        let n = 0, sq = 0;
        for (let yy = y; yy < y + Q; yy++) {
          for (let xx = x; xx < x + Q; xx++) {
            const i = yy * w + xx;
            if (!good[i]) continue;
            n++;
            for (let k = 0; k < 3; k++) { sum[k] += d[i * 4 + k]; sq += d[i * 4 + k] ** 2; }
          }
        }
        if (n < Q * Q * 0.95) continue;
        const mean = sum.map((v) => v / n);
        cands.push({ x, y, mean, std: Math.sqrt(Math.max(0, sq / n - (mean[0] ** 2 + mean[1] ** 2 + mean[2] ** 2))) });
      }
    }
    if (cands.length === 0) continue;
    const typicalStd = median(cands.map((q) => q.std));
    let best = cands[0], bestScore = Infinity;
    for (const q of cands) {
      const score = Math.hypot(q.mean[0] - typical[0], q.mean[1] - typical[1], q.mean[2] - typical[2])
        + 0.6 * Math.abs(q.std - typicalStd) + 0.3 * q.std; // a igualdad, la zona más pareja (sin pliegues)
      if (score < bestScore) { best = q; bestScore = score; }
    }
    return { sx: best.x / scale, sy: best.y / scale, size: P / scale, fraction: P / side, color: typical };
  }
  return { sx: 0, sy: 0, size: 0, fraction: 0, color: typical };
}

/**
 * Quita la luz y las sombras de la foto (variaciones lentas de brillo) y deja el tejido.
 * Estampada: se conserva el dibujo con el contraste suavizado. Lisa: el color típico de la muestra
 * con solo el grano del tejido (manchas, pliegues u otra ropa que se colara no dejan rastro).
 */
function flattenLight(ctx: CanvasRenderingContext2D, T: number, patterned: boolean) {
  const img = ctx.getImageData(0, 0, T, T);
  const d = img.data;
  // Huecos transparentes del recorte (fondo, piel quitada): se rellenan con el color típico de la tela
  const opaque = Array.from({ length: T * T }, (_, i) => i).filter((i) => d[i * 4 + 3] > 128);
  const solid = [0, 1, 2].map((c) => median(opaque.map((i) => d[i * 4 + c])));
  for (let i = 0; i < T * T; i++) {
    if (d[i * 4 + 3] <= 128) for (let c = 0; c < 3; c++) d[i * 4 + c] = solid[c];
    d[i * 4 + 3] = 255;
  }
  const L = new Float32Array(T * T);
  for (let i = 0; i < T * T; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2] + 1;
  // Desenfoque de caja separable (radio ~ 1/10 del parche: quita arrugas y sombras, deja el estampado), bordes repetidos
  const R = Math.round(T / 10);
  const blur = (src: Float32Array, horiz: boolean) => {
    const out = new Float32Array(T * T);
    for (let a = 0; a < T; a++) {
      for (let b = 0; b < T; b++) {
        let s = 0;
        for (let k = -R; k <= R; k++) {
          const t = Math.min(T - 1, Math.max(0, b + k));
          s += horiz ? src[a * T + t] : src[t * T + a];
        }
        out[horiz ? a * T + b : b * T + a] = s / (2 * R + 1);
      }
    }
    return out;
  };
  const low = blur(blur(L, true), false);
  let mean = 0;
  for (let i = 0; i < T * T; i++) mean += L[i];
  mean /= T * T;
  const amp = patterned ? 0.22 : 0.06;
  for (let i = 0; i < T * T; i++) {
    // brillo relativo sin la luz de la foto; los extremos (pliegues marcados) se suavizan con tanh
    const r = L[i] / low[i];
    const soft = 1 + amp * Math.tanh((r - 1) / amp);
    if (!patterned) {
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, solid[c] * soft);
      continue;
    }
    // estampado: solo se escala el brillo, los cambios de color del dibujo se conservan
    const k = Math.min(2, Math.max(0.5, (mean * soft) / L[i]));
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, d[i * 4 + c] * k);
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Muestra repetible sin costuras: de un cuadrado de lado T + B, la franja final se funde con la inicial,
 * así el borde derecho empalma con el izquierdo (y el de abajo con el de arriba).
 */
function seamless(src: CanvasRenderingContext2D, T: number, B: number, out: CanvasRenderingContext2D) {
  const S = T + B;
  const d = src.getImageData(0, 0, S, S).data;
  const img = out.createImageData(T, T);
  const o = img.data;
  const wt = (v: number) => (v < B ? v / B : 1); // peso de la muestra propia frente a la que viene de +T
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const wx = wt(x), wy = wt(y);
      // la muestra que viene de +T solo existe dentro del borde extra (x, y < B)
      const x2 = x < B ? x + T : x, y2 = y < B ? y + T : y;
      for (let c = 0; c < 4; c++) {
        const at = (xx: number, yy: number) => d[(yy * S + xx) * 4 + c];
        o[(y * T + x) * 4 + c] =
          wy * (wx * at(x, y) + (1 - wx) * at(x2, y)) + (1 - wy) * (wx * at(x, y2) + (1 - wx) * at(x2, y2));
      }
    }
  }
  out.putImageData(img, 0, 0);
}

const garmentCache = new Map<string, Promise<THREE.Texture>>();

/**
 * Tela de la prenda para el probador, a partir de su foto (de preferencia el recorte sin fondo ni modelo).
 * La foto entera no se pega sobre el 3D: cada catálogo la toma distinto (modelo posando, doblada, de costado)
 * y se vería deformada. Se usa una muestra de tela repetida a su escala real (las UV del 3D están en metros).
 * `sizeCm`: medida real del lado mayor de la prenda en la foto (su largo), para la escala del tejido.
 * `patterned`: prenda estampada (se conserva el dibujo); si no, tela lisa: su color y el grano del tejido,
 * sin los pliegues ni las zonas de otra ropa que se colaran en la muestra.
 */
export function garmentTexture(src: string, fallbackHex: string, sizeCm: number, patterned: boolean): Promise<THREE.Texture> {
  const key = `${src}|${fallbackHex}|${sizeCm}|${patterned}`;
  if (!garmentCache.has(key)) {
    garmentCache.set(key, (async () => {
      const T = 128;
      const c = document.createElement("canvas");
      c.width = c.height = T;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.fillStyle = fallbackHex;
      ctx.fillRect(0, 0, T, T);
      let meters = 0.12;
      try {
        const img = await loadImage(src);
        const s = fabricSample(img);
        if (s?.size) {
          // Se toma un 25 % más de tela para fundir los bordes
          const B = T / 4;
          const big = document.createElement("canvas");
          big.width = big.height = T + B;
          const bx = big.getContext("2d", { willReadFrequently: true })!;
          bx.drawImage(img, s.sx, s.sy, s.size * 1.25, s.size * 1.25, 0, 0, T + B, T + B);
          flattenLight(bx, T + B, patterned);
          seamless(bx, T, B, ctx);
          meters = Math.min(0.3, Math.max(0.05, s.fraction * sizeCm / 100));
        } else if (s) {
          ctx.fillStyle = `rgb(${s.color.join(",")})`;
          ctx.fillRect(0, 0, T, T);
        }
      } catch {
        // Sin imagen: queda el color de la variante
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / meters, 1 / meters);
      return t;
    })());
  }
  return garmentCache.get(key)!;
}

// ---------------------------------------------------------------------------------------------
// Rostro

type Detector = import("@mediapipe/tasks-vision").FaceDetector;
let detectorPromise: Promise<Detector> | null = null;

function getDetector(): Promise<Detector> {
  detectorPromise ??= (async () => {
    const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks("/mediapipe");
    return FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: "/models/blaze_face_short_range.tflite", delegate: "CPU" },
      runningMode: "IMAGE",
      minDetectionConfidence: 0.6,
    });
  })();
  return detectorPromise;
}

export class FaceError extends Error {}

/** Recorte del rostro: tamaño y posición fija de los ojos (centro entre ambos y distancia entre ellos, px). */
export const FACE_CROP = { w: 256, h: 320, eyeX: 128, eyeY: 140, eyeDist: 84 } as const;

const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Detecta el rostro en la foto, lo recorta en óvalo y estima el tono de piel. */
export async function extractFace(file: File): Promise<{ dataUrl: string; skin: string }> {
  if (!file.type.startsWith("image/")) throw new FaceError("El archivo no es una imagen.");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const src = document.createElement("canvas");
  src.width = Math.round(bitmap.width * scale);
  src.height = Math.round(bitmap.height * scale);
  const sctx = src.getContext("2d", { willReadFrequently: true })!;
  sctx.drawImage(bitmap, 0, 0, src.width, src.height);
  bitmap.close();

  const detector = await getDetector();
  const result = detector.detect(src);
  if (result.detections.length === 0) {
    throw new FaceError("No encontramos un rostro. Usa una foto de frente, con buena luz y sin lentes oscuros.");
  }
  if (result.detections.length > 1) {
    throw new FaceError("Hay más de una persona en la foto. Usa una foto donde salgas solo tú.");
  }
  const det = result.detections[0];
  const kp = det.keypoints; // ojo der., ojo izq., nariz, boca, oreja der., oreja izq. (normalizados)

  // Tono de piel: mejillas y frente; se promedian los píxeles bien iluminados (percentil 45–90 de
  // luminancia) para no arrastrar sombras ni brillos
  const eyeD = Math.hypot(kp[1].x - kp[0].x, kp[1].y - kp[0].y);
  const px: number[][] = [];
  const sample = (nx: number, ny: number, size: number) => {
    const s = Math.max(4, Math.round(size * src.width));
    const d = sctx.getImageData(Math.round(nx * src.width - s / 2), Math.round(ny * src.height - s / 2), s, s).data;
    for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
  };
  const cheekY = (kp[0].y + kp[3].y) / 2;
  sample((kp[0].x + kp[2].x) / 2 - (kp[2].x - kp[0].x) * 0.2, cheekY, eyeD * 0.35);
  sample((kp[1].x + kp[2].x) / 2 + (kp[1].x - kp[2].x) * 0.2, cheekY, eyeD * 0.35);
  sample((kp[0].x + kp[1].x) / 2, (kp[0].y + kp[1].y) / 2 - eyeD * 0.55, eyeD * 0.3);
  px.sort((p, q) => (p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11) - (q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11));
  const lit = px.slice(Math.floor(px.length * 0.45), Math.floor(px.length * 0.9));
  const avg = [0, 1, 2].map((k) => lit.reduce((sum, p) => sum + p[k], 0) / Math.max(lit.length, 1));
  const skin = toHex(avg[0], avg[1], avg[2]);

  // Recorte normalizado: ojos nivelados y siempre en el mismo lugar, para proyectarlo sobre la cara 3D
  const { w: W, h: H, eyeX, eyeY, eyeDist } = FACE_CROP;
  const [ea, eb] = [kp[0], kp[1]].map((k) => ({ x: k.x * src.width, y: k.y * src.height })).sort((p, q) => p.x - q.x);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const o = out.getContext("2d")!;
  o.translate(eyeX, eyeY);
  o.rotate(-Math.atan2(eb.y - ea.y, eb.x - ea.x));
  const k = eyeDist / Math.hypot(eb.x - ea.x, eb.y - ea.y);
  o.scale(k, k);
  o.translate(-(ea.x + eb.x) / 2, -(ea.y + eb.y) / 2);
  o.drawImage(src, 0, 0);
  o.setTransform(1, 0, 0, 1, 0, 0);
  // Óvalo del rostro (frente a mentón) con borde difuminado
  o.globalCompositeOperation = "destination-in";
  const cy = eyeY + eyeDist * 0.3, rx = eyeDist * 1.05, ry = eyeDist * 1.4;
  const grad = o.createRadialGradient(0, 0, 0.55, 0, 0, 1);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  o.translate(eyeX, cy);
  o.scale(rx, ry);
  o.fillStyle = grad;
  o.fillRect(-1, -1, 2, 2);
  return { dataUrl: out.toDataURL("image/png"), skin };
}
