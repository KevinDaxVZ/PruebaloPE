// Prendas a partir del cuerpo real: el cuerpo se corta en secciones horizontales (tronco, piernas) o
// perpendiculares al brazo; cada sección es la envolvente convexa de la malla, como una cinta de medir.
// Las prendas son tubos que pasan por esas secciones, agrandadas hasta el contorno de la talla elegida.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Body } from "./body";
import { DRAPE, type GarmentKind, type GarmentStyle, type Sleeve } from "./fit";
import { convexHull, jointOf, LABEL, type HumanAssets, type Shape } from "./human";

const CM = 0.01;
const TAU = Math.PI * 2;
const N = 64; // muestras angulares por sección

/** Sección polar: radio por ángulo alrededor de un centro. Ángulo i: θ = -π/2 + 2πi/N (u=0 costado, 0.25 frente). */
export type Ring = { cx: number; cz: number; r: Float32Array };

const theta = (i: number) => -Math.PI / 2 + (i / N) * TAU;
const SIN = Float32Array.from({ length: N }, (_, i) => Math.sin(theta(i)));
const COS = Float32Array.from({ length: N }, (_, i) => Math.cos(theta(i)));

function ringPoint(g: Ring, i: number): [number, number] {
  return [g.cx + g.r[i] * SIN[i], g.cz + g.r[i] * COS[i]];
}

/** Contorno en cm. */
export function circOf(g: Ring) {
  let p = 0;
  for (let i = 0; i < N; i++) {
    const a = ringPoint(g, i), b = ringPoint(g, (i + 1) % N);
    p += Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  return p / CM;
}

const mapR = (g: Ring, f: (r: number, i: number) => number): Ring => ({ ...g, r: g.r.map(f) });

/** Ensancha (o achica) la sección en paralelo hasta el contorno `circCm`. */
function scaleTo(g: Ring, circCm: number): Ring {
  const d = ((circCm - circOf(g)) * CM) / TAU;
  return mapR(g, (r) => Math.max(r + d, 0.002));
}

function lerpRing(a: Ring, b: Ring, t: number): Ring {
  return { cx: a.cx + (b.cx - a.cx) * t, cz: a.cz + (b.cz - a.cz) * t, r: a.r.map((r, i) => r + (b.r[i] - r) * t) };
}

/** Sección polar a partir de la envolvente convexa de puntos (x, z). */
function ringFromPoints(pts: [number, number][], center?: [number, number]): Ring | null {
  if (pts.length < 6) return null;
  const h = convexHull(pts);
  if (h.length < 3) return null;
  let cx = 0, cz = 0;
  for (const [x, z] of h) { cx += x; cz += z; }
  cx /= h.length;
  cz /= h.length;
  if (center) [cx, cz] = center;
  const r = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const dx = SIN[i], dz = COS[i];
    let best = 0;
    for (let k = 0; k < h.length; k++) {
      const [ax, az] = h[k], [bx, bz] = h[(k + 1) % h.length];
      // intersección del rayo (centro + t·d) con el segmento a-b
      const ex = bx - ax, ez = bz - az;
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((ax - cx) * ez - (az - cz) * ex) / den;
      const s = ((ax - cx) * dz - (az - cz) * dx) / den;
      if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) best = Math.max(best, t);
    }
    r[i] = best || 0.002;
  }
  return { cx, cz, r };
}

/** Secciones muestreadas a lo largo de y, interpoladas linealmente. */
export class Profile {
  constructor(readonly y0: number, readonly step: number, readonly rings: Ring[]) {}
  get y1() { return this.y0 + this.step * (this.rings.length - 1); }

  at(y: number): Ring {
    const f = Math.min(Math.max((y - this.y0) / this.step, 0), this.rings.length - 1);
    const i = Math.min(Math.floor(f), this.rings.length - 2);
    return lerpRing(this.rings[i], this.rings[i + 1], f - i);
  }

  /**
   * Cortes exactos cada `step` m: intersección de los triángulos con el plano horizontal y envolvente convexa.
   * `pos` son posiciones [x, y, z] por vértice y `tris` índices de a tres.
   */
  static fromMesh(pos: Float32Array, tris: Uint32Array, y0: number, y1: number, step = 0.01): Profile {
    const count = Math.max(2, Math.round((y1 - y0) / step) + 1);
    const slices: [number, number][][] = Array.from({ length: count }, () => []);
    for (let f = 0; f < tris.length; f += 3) {
      const v = [tris[f] * 3, tris[f + 1] * 3, tris[f + 2] * 3];
      const ys = v.map((o) => pos[o + 1]);
      const lo = Math.max(0, Math.ceil((Math.min(...ys) - y0) / step));
      const hi = Math.min(count - 1, Math.floor((Math.max(...ys) - y0) / step));
      for (let k = lo; k <= hi; k++) {
        const y = y0 + k * step;
        for (let e = 0; e < 3; e++) {
          const a = v[e], b = v[(e + 1) % 3];
          const ya = pos[a + 1], yb = pos[b + 1];
          if ((ya - y) * (yb - y) > 0 || ya === yb) continue;
          const t = (y - ya) / (yb - ya);
          slices[k].push([pos[a] + (pos[b] - pos[a]) * t, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * t]);
        }
      }
    }
    const raw = slices.map((pts) => ringFromPoints(pts));
    // Huecos: se copia la sección vecina más cercana
    for (let k = 0; k < count; k++) {
      if (raw[k]) continue;
      for (let d = 1; d < count; d++) {
        const n = raw[k - d] ?? raw[k + d];
        if (n) { raw[k] = { ...n, r: n.r.slice() }; break; }
      }
    }
    const rings = raw as Ring[];
    // Suavizado vertical (gaussiano) + margen local para que la tela no quede por dentro donde el
    // cuerpo sobresale de la versión suavizada
    const gauss = (get: (k: number) => number) => (k: number) => {
      let s = 0, w = 0;
      for (let d = -4; d <= 4; d++) {
        const j = Math.min(Math.max(k + d, 0), count - 1), wt = Math.exp(-(d * d) / 8);
        s += get(j) * wt;
        w += wt;
      }
      return s / w;
    };
    const smooth: Ring[] = rings.map((g) => ({ ...g, r: new Float32Array(N) }));
    for (let k = 0; k < count; k++) {
      smooth[k].cx = gauss((j) => rings[j].cx)(k);
      smooth[k].cz = gauss((j) => rings[j].cz)(k);
    }
    for (let i = 0; i < N; i++) {
      const s1 = rings.map((_, k) => gauss((j) => rings[j].r[i])(k));
      const deficit = rings.map((g, k) => Math.max(0, g.r[i] - s1[k]));
      const env = deficit.map((_, k) => Math.max(...deficit.slice(Math.max(0, k - 2), k + 3)));
      for (let k = 0; k < count; k++) smooth[k].r[i] = s1[k] + gauss((j) => env[j])(k);
    }
    return new Profile(y0, step, smooth);
  }
}

/**
 * Tubo a través de secciones (i = 0 en la espalda, N/4 al frente).
 * UV en metros sobre la tela: u = recorrido del contorno desde el centro del frente, v = altura.
 * Así el tejido se repite a la misma escala en tronco, mangas y piernas.
 */
export function loft(ys: number[], ringAt: (y: number) => Ring): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const FRONT = N / 4;
  for (const y of ys) {
    const g = ringAt(y);
    const pts = Array.from({ length: N + 1 }, (_, i) => ringPoint(g, i % N));
    const arc = [0];
    for (let i = 1; i <= N; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (let i = 0; i <= N; i++) {
      pos.push(pts[i][0], y, pts[i][1]);
      uv.push(arc[i] - arc[FRONT], y);
    }
  }
  const row = N + 1;
  for (let j = 0; j < ys.length - 1; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function range(y0: number, y1: number, steps: number): number[] {
  return Array.from({ length: steps + 1 }, (_, i) => y0 + ((y1 - y0) * i) / steps);
}

// ---------------------------------------------------------------------------------------------
// Rig: secciones y puntos de referencia del cuerpo ya deformado

export type Rig = {
  H: number;
  y: {
    crotch: number; hip: number; waist: number; chest: number; armpit: number; shoulder: number;
    neck: number; neckTop: number; knee: number; ankle: number; eyes: number;
  };
  torso: Profile; // tronco; bajo la entrepierna, envolvente de ambas piernas
  leg: Profile; // pierna izquierda (x > 0); la derecha es simétrica
  arm: Profile; // eje local del brazo: y=0 en el hombro, hacia abajo negativo
  armLen: number;
  armFrame: { position: [number, number, number]; quaternion: [number, number, number, number] };
  head: { center: [number, number, number]; radii: [number, number, number] };
};

const meanY = (p: Float32Array, idx: number[]) => idx.reduce((s, i) => s + p[i * 3 + 1], 0) / idx.length;

export function buildRig(A: HumanAssets, s: Shape): Rig {
  const p = s.pos, H = s.H;
  const lab = A.labels;
  const shoulder = p[8274 * 3 + 1];
  const y = {
    crotch: p[A.crotch * 3 + 1],
    hip: meanY(p, A.rulers.hips),
    waist: meanY(p, A.rulers.waist),
    chest: meanY(p, A.rulers.bust),
    shoulder,
    neck: p[7478 * 3 + 1], // base del cuello, donde nace el hombro
    neckTop: meanY(p, A.rulers.neck),
    knee: meanY(p, A.rulers.knee),
    ankle: meanY(p, A.rulers.ankle),
    eyes: jointOf(A, p, "eye.L____head").y,
    armpit: shoulder - 0.068 * H,
  };

  // Triángulos del cuerpo (índices de la malla original) que cumplen una condición en sus 3 vértices
  const { bodyIndex: bi, bodyMap: map } = A;
  const trisWhere = (keep: (i: number) => boolean) => {
    const out: number[] = [];
    for (let f = 0; f < bi.length; f += 3) {
      const a = map[bi[f]], b = map[bi[f + 1]], c = map[bi[f + 2]];
      if (keep(a) && keep(b) && keep(c)) out.push(a, b, c);
    }
    return Uint32Array.from(out);
  };
  const inTorso = (i: number) => {
    const l = lab[i];
    // la parte alta del brazo (deltoides) cuenta como hombro: ahí va la costura de la manga
    return l === LABEL.torso || l === LABEL.thigh || l === LABEL.shin || (l === LABEL.head && p[i * 3 + 1] < y.neckTop + 0.02)
      || (l === LABEL.upperarm && p[i * 3 + 1] > y.armpit + 0.015);
  };
  const torso = Profile.fromMesh(p, trisWhere(inTorso), y.ankle, y.neckTop);
  const leg = Profile.fromMesh(p, trisWhere((i) => (lab[i] === LABEL.thigh || lab[i] === LABEL.shin) && p[i * 3] > 0),
    y.ankle - 0.02, y.crotch + 0.03);

  // Brazo izquierdo en su marco local (eje del hombro a la muñeca)
  const S = jointOf(A, p, "upperarm01.L____head");
  const W = jointOf(A, p, "wrist.L____head");
  const axis = W.clone().sub(S);
  const armLen = axis.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis.normalize());
  const qi = q.clone().invert();
  const v = new THREE.Vector3();
  const local = new Float32Array(p.length);
  for (let i = 0; i < A.bodyN; i++) {
    v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).sub(S).applyQuaternion(qi);
    local[i * 3] = v.x;
    local[i * 3 + 1] = v.y;
    local[i * 3 + 2] = v.z;
  }
  const arm = Profile.fromMesh(local, trisWhere((i) => (lab[i] === LABEL.upperarm || lab[i] === LABEL.forearm) && p[i * 3] > 0),
    -armLen, 0.03);

  // Cabeza (para la gorra): caja de los vértices desde los ojos hacia arriba
  let x1 = 0, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < A.bodyN; i++) {
    if (lab[i] !== LABEL.head || p[i * 3 + 1] < y.eyes - 0.02) continue;
    x1 = Math.max(x1, Math.abs(p[i * 3]));
    y0 = Math.min(y0, p[i * 3 + 1]);
    y1 = Math.max(y1, p[i * 3 + 1]);
    z0 = Math.min(z0, p[i * 3 + 2]);
    z1 = Math.max(z1, p[i * 3 + 2]);
  }
  return {
    H, y, torso, leg, arm, armLen,
    armFrame: { position: [S.x, S.y, S.z], quaternion: [q.x, q.y, q.z, q.w] },
    head: { center: [0, (y0 + y1) / 2, (z0 + z1) / 2], radii: [x1, (y1 - y0) / 2, (z1 - z0) / 2] },
  };
}

// ---------------------------------------------------------------------------------------------
// Prendas

export type GarmentSpec = {
  kind: GarmentKind;
  sleeve: Sleeve;
  m: Record<string, number>; // medidas de la talla (cm)
  name: string;
  bra?: boolean; // sostén: solo la banda del busto, sin hombros (ropa interior base)
  brief?: boolean; // trusa: tiro bajo, de la cadera a la entrepierna
  style?: GarmentStyle; // tirantes, escote, abertura, satén (el recorte lo hace details.ts)
};

/** Contorno (cm) del tronco ya ocupado por prendas interiores, para que las capas no se crucen. */
export type Layer = (y: number) => number;
const none: Layer = () => 0;

/** Interpolación lineal por tramos de pares [y, valor]. */
function piecewise(points: [number, number][], y: number) {
  const p = [...points].sort((a, b) => a[0] - b[0]);
  if (y <= p[0][0]) return p[0][1];
  for (let i = 0; i < p.length - 1; i++) {
    if (y <= p[i + 1][0]) {
      const t = (y - p[i][0]) / (p[i + 1][0] - p[i][0]);
      return p[i][1] + (p[i + 1][1] - p[i][1]) * t;
    }
  }
  return p[p.length - 1][1];
}

/** Sección de la pernera izquierda de un pantalón ya puesto (null fuera de su largo). */
export type LegRing = (y: number) => Ring | null;

/** Tronco a la altura y; bajo la entrepierna, envolvente de ambas piernas y de las perneras del pantalón. */
function torsoAt(rig: Rig, y: number, legs?: LegRing): Ring {
  const g = rig.torso.at(y);
  const L = legs?.(y);
  if (!L) return g;
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    pts.push(ringPoint(g, i));
    const [x, z] = ringPoint(L, i);
    pts.push([x, z], [-x, z]);
  }
  return ringFromPoints(pts) ?? g;
}

export type GarmentMeshes = {
  legRing?: LegRing; // perneras (pantalones), para que lo que va encima las cubra
  torso?: THREE.BufferGeometry;
  sleeve?: THREE.BufferGeometry; // en el marco local del brazo (se dibuja dos veces, espejada)
  leg?: THREE.BufferGeometry; // pierna izquierda (se espeja)
  layer: Layer;
};

/** Dónde termina la manga (eje del brazo, y<0): depende de la talla, no solo del tipo de manga. */
function sleeveEnd(rig: Rig, g: GarmentSpec, body: Body) {
  // Si la talla es más ancha de hombros que el cuerpo, la costura cae y la manga baja
  const drop = Math.max(0, ((g.m.hombros ?? body.shoulder) - body.shoulder) / 2) * CM;
  if (g.m.manga) return -Math.min(g.m.manga * CM + drop - 0.04, rig.armLen - 0.01);
  if (g.sleeve === "short") {
    // ~14 cm desde la articulación del hombro para un largo de 70 cm; tallas más largas, mangas más largas
    const len = (14 * (g.kind === "dress" ? 70 : g.m.largo ?? 70)) / 70; // el largo de un vestido no alarga la manga
    return -Math.min(len * CM * (rig.H / 1.65) + drop, rig.armLen * 0.6);
  }
  return -rig.armLen + 0.02 - Math.min(drop, 0.02);
}

/**
 * Capa interior vista por la prenda que va encima: la tela no se quiebra en escalón sobre un vuelo
 * (falda plisada, pretina), cae inclinada desde arriba (~6 cm de contorno menos cada 10 cm hacia arriba).
 */
function draped(inner: Layer, below: number): Layer {
  return (y) => {
    let c = inner(y);
    if (y >= below) return c; // más arriba, los hombros harían un embudo en el cuello
    for (let d = 0.01; d <= 0.15; d += 0.01) c = Math.max(c, inner(y - d) - d * 60);
    return c;
  };
}

function topGarment(rig: Rig, g: GarmentSpec, layer: Layer, ease: number, legs: LegRing | undefined, body: Body): GarmentMeshes {
  // hasta 12 cm sobre la cintura: cubre la pretina de una falda o pantalón, sin llegar a los hombros
  const inner = draped(layer, rig.y.waist + 0.12);
  const chestC = g.m.pecho ?? g.m.busto ?? 100;
  const waistC = g.m.cintura ?? chestC * 0.94;
  const hipC = g.m.cadera ?? chestC * 0.96;
  // Sostén: desde bajo el busto hasta un poco antes de la axila; resto de prendas: del cuello al largo de la talla
  const top = g.bra ? rig.y.chest + (rig.y.armpit - rig.y.chest) * 0.5 : rig.y.neck - 0.004; // cuello redondo
  const hem = g.bra
    ? rig.y.chest - (rig.y.chest - rig.y.waist) * 0.38
    // largo de tabla: en plano desde el punto alto del hombro (base del cuello); cae ~DRAPE cm menos
    : Math.max(0.05 * rig.H, rig.y.neck - ((g.m.largo ?? 68) - DRAPE) * CM);
  const target = (y: number) =>
    piecewise([[rig.y.hip, hipC], [rig.y.waist, waistC], [rig.y.chest, chestC], [rig.y.armpit, chestC]], y);
  const armpitC = circOf(torsoAt(rig, rig.y.armpit, legs));
  const C = (y: number) => {
    const here = circOf(torsoAt(rig, y, legs));
    let t = target(y);
    if (y > rig.y.armpit) {
      // De la axila al cuello la holgura sobrante se reduce suave (sin escalón en los hombros)
      const k = Math.min(1, (y - rig.y.armpit) / (rig.y.neck - rig.y.armpit));
      // sobre el hombro la tela se apoya: poca holgura (si no, se ve abombado)
      t = here * 1.02 + 0.6 + Math.max(0, chestC - armpitC) * (1 - k) ** 4;
    }
    return Math.max(t, here + ease, inner(y) + ease);
  };
  // Bajo la cadera la prenda cae recta desde su punto más ancho (no se abre como falda)
  const atHip = scaleTo(torsoAt(rig, rig.y.hip, legs), C(rig.y.hip));
  // Envolvente de todo lo que cuelga: la sección de la cadera y, debajo, cuerpo y prendas interiores
  const hangPts: [number, number][] = [];
  const addRing = (g: Ring) => { for (let i = 0; i < N; i++) hangPts.push(ringPoint(g, i)); };
  addRing(atHip);
  for (const y of range(hem, rig.y.hip, 16)) {
    const below = torsoAt(rig, y, legs);
    addRing(mapR(below, (r) => r + 0.01));
    if (inner(y) > 0) addRing(scaleTo(below, inner(y) + ease));
  }
  const hang = ringFromPoints(hangPts) ?? atHip;
  const ringAt = (y: number): Ring => {
    if (y < rig.y.hip) return hang;
    const r = scaleTo(torsoAt(rig, y, legs), C(y));
    // Desde media altura entre cintura y pecho hasta la cadera se abre de a poco hacia el ancho con el que
    // cae (mismo centro para comparar): sobre una falda con vuelo no se forma un escalón
    const blendTop = rig.y.waist + (rig.y.chest - rig.y.waist) * 0.5;
    if (y >= blendTop) return r;
    const k = 1 - (y - rig.y.hip) / (blendTop - rig.y.hip);
    const h = ringFromPoints(hangPts, [r.cx, r.cz]) ?? r;
    const a = ringFromPoints(Array.from({ length: N }, (_, i) => ringPoint(atHip, i)), [r.cx, r.cz]) ?? r;
    return mapR(r, (v, i) => v + Math.max(0, h.r[i] - a.r[i]) * k * k);
  };
  const torso = loft(range(hem, top, 70), ringAt);

  const sleeve = sleeveMesh(rig, g, body, chestC);
  return { torso, sleeve, layer: (y) => (y >= hem && y <= top ? circOf(ringAt(y)) : layer(y)) };
}

function sleeveMesh(rig: Rig, g: GarmentSpec, body: Body, chestC: number): THREE.BufferGeometry | undefined {
  if (g.sleeve === "none") return undefined;
  const end = sleeveEnd(rig, g, body);
  // Manga más ancha cuanto más grande es la talla respecto al cuerpo
  const loose = Math.min(Math.max(chestC / body.chest, 1.12), 1.5) * (g.kind === "jacket" ? 1.1 : 1);
  return loft(range(end, 0.03, 30), (y) => {
    const r = rig.arm.at(y);
    return scaleTo(r, circOf(r) * loose + 1.5);
  });
}

function pantsGarment(rig: Rig, g: GarmentSpec, inner: Layer, body: Body): GarmentMeshes {
  const waistC = Math.max(g.m.cintura ?? body.waist + 2, body.waist + 1);
  const hipC = Math.max(g.m.cadera ?? body.hip + 6, body.hip + 2);
  // Pretina: a la altura que da el tiro (entrepierna → pretina; el tiro se mide por la costura curva, ~80 % vertical)
  const top = g.brief ? rig.y.hip + (rig.y.waist - rig.y.hip) * 0.45
    : g.m.tiro ? Math.min(Math.max(rig.y.crotch + g.m.tiro * 0.8 * CM, rig.y.hip + 0.02), rig.y.waist + 0.03)
      : rig.y.waist + 0.012;
  const pelvisC = (y: number) =>
    Math.max(piecewise([[rig.y.crotch, hipC * 0.95], [rig.y.hip, hipC], [Math.max(top, rig.y.hip + 0.01), waistC]], y),
      circOf(torsoAt(rig, y)) + 2.5, inner(y) + 1.5);
  const bottom = rig.y.crotch - 0.015;
  const torso = loft(range(bottom, top, 36), (y) => scaleTo(torsoAt(rig, y), pelvisC(y)));

  // Ruedo: largo de la talla medido desde la pretina. Si es más largo que la pierna, el sobrante se arruga en el piso
  const FLOOR = 0.008;
  const wanted = g.brief ? rig.y.crotch - 0.025
    : g.m.largo ? top - g.m.largo * CM
      : g.kind === "shorts" ? top - 0.46 : rig.y.ankle - 0.01;
  const hemY = Math.min(Math.max(wanted, FLOOR), rig.y.crotch - 0.03);
  const extra = Math.max(0, FLOOR - wanted) / CM; // cm que sobran
  const pool = (y: number) => (extra > 0 && y < rig.y.ankle + 0.1 ? extra * 0.7 * (1 - (y - FLOOR) / (rig.y.ankle + 0.1 - FLOOR)) : 0);
  const s = Math.max(1.07, hipC / body.hip);
  const kneeC = circOf(rig.leg.at(rig.y.knee)) * s;
  const legRing = (y: number) => {
    const r = rig.leg.at(y);
    const c = circOf(r);
    const want = y < rig.y.knee ? Math.max(c * 1.1, kneeC * 0.92) : c * s;
    return scaleTo(r, Math.max(want, c + 2.5) + pool(y));
  };
  const leg = loft(range(hemY, rig.leg.y1, 60), legRing);
  return {
    torso, leg, layer: (y) => (y <= top ? pelvisC(y) : inner(y)),
    legRing: (y) => (y >= hemY && y <= rig.leg.y1 ? legRing(y) : null),
  };
}

function skirtLength(name: string) {
  if (/larg/i.test(name)) return 92;
  if (/cort/i.test(name)) return 42;
  if (/midi/i.test(name)) return 68;
  return 58;
}

/** Falda (o parte baja de un vestido): de la cintura al ruedo, con vuelo. */
function skirtRing(rig: Rig, y: number, waistC: number, hipC: number, hem: number, flare: number): Ring {
  const fitted = (y: number) => {
    const r = torsoAt(rig, y);
    return scaleTo(r, Math.max(piecewise([[rig.y.hip, hipC], [rig.y.waist, waistC]], y), circOf(r) + 1.5));
  };
  const hanging = (y: number) => {
    const atHip = scaleTo(torsoAt(rig, rig.y.hip), hipC);
    const t = Math.max(0, rig.y.hip - y) / Math.max(rig.y.hip - hem, 1e-3);
    const legs = torsoAt(rig, y);
    return mapR(atHip, (r, i) => Math.max(r * (1 + (flare - 1) * t), legs.r[i] + 0.012));
  };
  // Alrededor de la cadera (±4 cm) se pasa de ceñida a suelta de a poco: sin quiebre ni línea marcada
  const BAND = 0.04;
  if (y >= rig.y.hip + BAND) return fitted(y);
  if (y <= rig.y.hip - BAND) return hanging(y);
  const k = (y - (rig.y.hip - BAND)) / (2 * BAND), w = k * k * (3 - 2 * k);
  const a = fitted(y), b = hanging(y);
  return {
    cx: a.cx * w + b.cx * (1 - w),
    cz: a.cz * w + b.cz * (1 - w),
    r: a.r.map((v, i) => v * w + b.r[i] * (1 - w)),
  };
}

function skirtGarment(rig: Rig, g: GarmentSpec, body: Body): GarmentMeshes {
  const waistC = Math.max(g.m.cintura ?? body.waist + 1, body.waist + 1);
  const hipC = Math.max(g.m.cadera ?? body.hip + 5, body.hip + 3);
  const hem = Math.max(0.03, rig.y.waist - (g.m.largo ?? skirtLength(g.name)) * CM);
  const flare = /plisad|tablead/i.test(g.name) ? 1.45 : /larg/i.test(g.name) ? 1.2 : 1.3;
  const top = rig.y.waist + 0.01;
  const torso = loft(range(hem, top, 60), (y) => skirtRing(rig, y, waistC, hipC, hem, flare));
  return { torso, layer: (y) => (y >= rig.y.hip && y <= top ? hipC : 0) };
}

function dressGarment(rig: Rig, g: GarmentSpec, body: Body): GarmentMeshes {
  const chestC = Math.max(g.m.busto ?? g.m.pecho ?? body.chest + 5, body.chest + 1.5);
  const waistC = Math.max(g.m.cintura ?? body.waist + 4, body.waist + 1.5);
  const hipC = Math.max(g.m.cadera ?? body.hip + 6, body.hip + 3);
  const top = rig.y.neck - 0.004;
  const hem = Math.max(0.03, rig.y.neck - ((g.m.largo ?? 100) - DRAPE) * CM);
  const ringAt = (y: number): Ring => {
    if (y < rig.y.waist) return skirtRing(rig, y, waistC, hipC, hem, 1.3);
    const r = torsoAt(rig, y);
    const t = y > rig.y.armpit ? circOf(r) * 1.02 + 0.6 : piecewise([[rig.y.waist, waistC], [rig.y.chest, chestC], [rig.y.armpit, chestC]], y);
    return scaleTo(r, Math.max(t, circOf(r) + 1.5));
  };
  const torso = loft(range(hem, top, 90), ringAt);
  // Vestido con mangas (camisero, de manga corta…); los de tirantes se recortan con alphaMap (details.ts)
  return { torso, sleeve: sleeveMesh(rig, g, body, chestC), layer: (y) => (y >= hem ? circOf(ringAt(y)) : 0) };
}

/**
 * Zapatilla del pie izquierdo sobre una horma paramétrica: del pie solo se toman largo, ancho y alto por
 * rebanada (muy suavizados, así no se marcan los dedos) y se arma una zapatilla deportiva: puntera redonda
 * más ancha que los dedos, cuello a la altura del tobillo, suela gruesa que sobresale, cordonera con cordones
 * y talonera. `length` alarga hacia la punta cuando la talla es mayor que el pie.
 */
export function shoeGeometry(A: HumanAssets, s: Shape, normals: Float32Array, length = 1) {
  void normals;
  const p = s.pos;
  const isFoot = (i: number) => A.labels[i] === LABEL.foot && p[i * 3] > 0;
  // Coordenadas intercambiadas (x, z, y) para cortar a lo largo de z con Profile.fromMesh
  const swapped = new Float32Array(p.length);
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < A.bodyN; i++) {
    swapped[i * 3] = p[i * 3];
    swapped[i * 3 + 1] = p[i * 3 + 2];
    swapped[i * 3 + 2] = p[i * 3 + 1];
    if (isFoot(i)) { z0 = Math.min(z0, p[i * 3 + 2]); z1 = Math.max(z1, p[i * 3 + 2]); }
  }
  const { bodyIndex: bi, bodyMap: map } = A;
  const tris: number[] = [];
  for (let f = 0; f < bi.length; f += 3) {
    const a = map[bi[f]], b = map[bi[f + 1]], c = map[bi[f + 2]];
    if (isFoot(a) && isFoot(b) && isFoot(c)) tris.push(a, b, c);
  }
  const STEP = 0.004;
  const prof = Profile.fromMesh(swapped, Uint32Array.from(tris), z0 + STEP, z1 - STEP, STEP);

  // Medidas del pie por rebanada: centro, medio ancho y alto (suavizadas ~2,5 cm)
  const raw = prof.rings.map((g) => {
    let x0 = Infinity, x1 = -Infinity, top = 0;
    for (let j = 0; j < N; j++) {
      const [x, y] = ringPoint(g, j);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); top = Math.max(top, y);
    }
    return [(x0 + x1) / 2, (x1 - x0) / 2, top];
  });
  const sigma = 0.025 / STEP;
  const smooth = raw.map((_, k) => {
    const acc = [0, 0, 0];
    let wsum = 0;
    for (let d = -Math.ceil(2 * sigma); d <= Math.ceil(2 * sigma); d++) {
      const q = raw[Math.min(raw.length - 1, Math.max(0, k + d))];
      const w = Math.exp(-(d * d) / (2 * sigma * sigma));
      for (let c = 0; c < 3; c++) acc[c] += q[c] * w;
      wsum += w;
    }
    // el alto y el ancho no bajan del pie real (envolvente)
    return [acc[0] / wsum, Math.max(acc[1] / wsum, raw[k][1]), Math.max(acc[2] / wsum, raw[k][2])];
  });
  const foot = (z: number) => {
    const f = Math.min(Math.max((z - prof.y0) / STEP, 0), smooth.length - 1);
    const i = Math.min(Math.floor(f), smooth.length - 2), t = f - i;
    return smooth[i].map((v, c) => v + (smooth[i + 1][c] - v) * t);
  };

  const L = z1 - z0, k = L / 0.26; // escala respecto de un pie de 26 cm
  const zH = z0 - 0.006, zT = z1 + 0.008;
  const SOLE = 0.026 * Math.min(Math.max(k, 0.85), 1.1), BASE = 0.012;
  const RH = 0.02, RT = 0.04;
  const ease = (v: number) => Math.min(Math.max(v, 0), 1);
  // Planta redondeada en talón y puntera (cuartos de elipse)
  const roundAt = (z: number) => {
    const fh = z - zH < RH ? Math.sqrt(1 - (1 - (z - zH) / RH) ** 2) : 1;
    const ft = zT - z < RT ? Math.sqrt(1 - (1 - (zT - z) / RT) ** 2) : 1;
    return Math.max(Math.min(fh, ft), 0.22);
  };
  const toeRound = (z: number) => (zT - z < RT ? Math.sqrt(1 - (1 - (zT - z) / RT) ** 2) : 1);
  const spring = (z: number) => 0.008 * ease((z - (zT - 0.05)) / 0.05) ** 2; // la punta sube un poco
  const tI = 0.55, instepZ = zH + (zT - zH) * tI;
  const collar = 0.068 * k, toeH = 0.036 * k;
  const instepH = foot(instepZ)[2] + 0.008;
  /** Alto de la capellada: cuello en el talón, sube al empeine y baja a la puntera redonda. */
  const topAt = (z: number) => {
    const t = (z - zH) / (zT - zH);
    const line = t < tI ? collar + (instepH - collar) * (t / tI) : instepH + (toeH - instepH) * ease((t - tI) / (1 - tI));
    const h = Math.max(foot(z)[2] + 0.008, line);
    return BASE + (h - BASE) * Math.max(toeRound(z), 0.3);
  };
  const widthAt = (z: number) => (foot(z)[1] + 0.006) * roundAt(z);
  const centerAt = (z: number) => foot(z)[0];

  const zs = range(zH, zT, 72);
  const out = (z: number) => zH + (z - zH) * length; // largo según la talla
  const spow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;

  type Section = (z: number, j: number) => [number, number];
  /** Tubo cerrado a lo largo de z (con tapas en talón y punta); color opcional por vértice. */
  const tube = (section: Section, color?: (y: number) => [number, number, number]) => {
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    const row = N + 1;
    const add = (x: number, y: number, z: number, u: number) => {
      pos.push(x, y + spring(z), out(z));
      uv.push(u, z - zH);
      if (color) col.push(...color(y));
    };
    for (const z of zs) for (let i = 0; i <= N; i++) { const [x, y] = section(z, i % N); add(x, y, z, ((i - N / 4) / N) * 0.24); }
    for (let r = 0; r < zs.length - 1; r++) {
      for (let i = 0; i < N; i++) {
        const a = r * row + i, b = a + 1, c = a + row, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    for (const [r, flip] of [[0, true], [zs.length - 1, false]] as const) {
      const z = zs[r];
      let cx = 0, cy = 0;
      for (let i = 0; i < N; i++) { const [x, y] = section(z, i); cx += x; cy += y; }
      const center = pos.length / 3;
      add(cx / N, cy / N, z, 0);
      for (let i = 0; i < N; i++) {
        const a = r * row + i, b = a + 1;
        idx.push(...(flip ? [center, b, a] : [center, a, b]));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    if (color) geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Capellada: superelipse algo cuadrada entre la base (dentro de la suela) y el alto de la horma
  const E = 2 / 2.6;
  const upperAt: Section = (z, j) => {
    const top = topAt(z), a = (top - BASE) / 2;
    return [centerAt(z) + widthAt(z) * spow(SIN[j], E), BASE + a + a * spow(COS[j], E)];
  };
  // Suela: misma planta, 3 mm más ancha, paredes casi rectas; banda inferior oscura (la que pisa)
  const soleAt: Section = (z, j) => {
    const a = SOLE / 2;
    return [centerAt(z) + (widthAt(z) + 0.003) * spow(SIN[j], 0.5), a + a * spow(COS[j], 0.5)];
  };
  const MID: [number, number, number] = [0.94, 0.93, 0.91], TREAD: [number, number, number] = [0.2, 0.21, 0.25];
  const upper = tube(upperAt);
  const sole = tube(soleAt, (y) => (y < 0.0045 ? TREAD : MID));

  // Cordonera: franja angosta sobre el empeine, apenas sobre la capellada; cordones cruzados encima
  const lace: THREE.BufferGeometry[] = [];
  const panel = (() => {
    const pos: number[] = [], idx: number[] = [];
    const za = zH + (zT - zH) * 0.4, zb = zH + (zT - zH) * 0.76, steps = 14, across = 6;
    for (let r = 0; r <= steps; r++) {
      const z = za + ((zb - za) * r) / steps;
      const top = topAt(z), a = (top - BASE) / 2, w = widthAt(z);
      for (let c = 0; c <= across; c++) {
        const phi = -0.4 + (0.8 * c) / across;
        pos.push(centerAt(z) + (w + 0.0015) * spow(Math.sin(phi), E), BASE + a + (a + 0.0015) * spow(Math.cos(phi), E) + spring(z), out(z));
      }
    }
    for (let r = 0; r < steps; r++) {
      for (let c = 0; c < across; c++) {
        const a = r * (across + 1) + c, b = a + 1, d = a + across + 1, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  for (let i = 0; i < 5; i++) {
    const z = zH + (zT - zH) * (0.45 + i * 0.065);
    const top = topAt(z) + 0.003, w = widthAt(z) * 0.42;
    const bar = new THREE.BoxGeometry(w * 2, 0.0028, 0.005);
    bar.rotateZ(i % 2 ? 0.08 : -0.08);
    bar.translate(centerAt(z), top + spring(z), out(z));
    bar.deleteAttribute("uv"); // mismas columnas que la cordonera para unirlas
    lace.push(bar.toNonIndexed());
  }
  const laces = mergeGeometries(lace) ?? lace[0];

  // Talonera: banda alrededor del talón, de la suela a media altura
  const counter = (() => {
    const pos: number[] = [], idx: number[] = [];
    const zb = zH + (zT - zH) * 0.24, steps = 12;
    const js = Array.from({ length: N + 1 }, (_, i) => i).filter((i) => COS[i % N] < 0.15); // mitad inferior
    for (let r = 0; r <= steps; r++) {
      const z = zH + ((zb - zH) * r) / steps;
      const top = topAt(z), a = (top - BASE) / 2, w = widthAt(z);
      for (const i of js) {
        const j = i % N;
        pos.push(centerAt(z) + (w + 0.001) * spow(SIN[j], E), BASE + a + (a + 0.001) * spow(COS[j], E) + spring(z), out(z));
      }
    }
    const m = js.length;
    for (let r = 0; r < steps; r++) {
      for (let c = 0; c < m - 1; c++) {
        const a = r * m + c, b = a + 1, d = a + m, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();

  // cordonera y talonera van en el tono oscuro del acento; los cordones, claros encima
  const accents = mergeGeometries([panel.toNonIndexed(), counter.toNonIndexed()]) ?? counter;
  return { upper, sole, laces, accents };
}

/** Geometrías de cada prenda, en orden de capas (de adentro hacia afuera). */
export function buildOutfit(rig: Rig, body: Body, garments: GarmentSpec[]) {
  const order: GarmentKind[] = ["shoes", "pants", "shorts", "skirt", "dress", "top", "jacket", "cap"];
  const sorted = [...garments].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  let inner: Layer = none;
  let legs: LegRing | undefined;
  return sorted.map((g) => {
    let meshes: GarmentMeshes = { layer: inner };
    if (g.kind === "top" || g.kind === "jacket") meshes = topGarment(rig, g, inner, g.kind === "jacket" ? 4.5 : 2.5, legs, body);
    else if (g.kind === "pants" || g.kind === "shorts") meshes = pantsGarment(rig, g, inner, body);
    else if (g.kind === "skirt") meshes = skirtGarment(rig, g, body);
    else if (g.kind === "dress") meshes = dressGarment(rig, g, body);
    legs = meshes.legRing ?? legs;
    const prev = inner, cur = meshes.layer;
    inner = (y) => Math.max(prev(y), cur(y));
    return { spec: g, ...meshes };
  });
}
