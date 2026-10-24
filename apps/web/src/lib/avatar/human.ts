// Cuerpo humano realista (malla MakeHuman hm08, CC0) deformado a las medidas del cliente.
// 1) mezcla de targets de sexo, etnia, peso, musculatura y busto
// 2) ajuste fino con los targets de medida hasta igualar estatura, entrepierna, hombros, busto, cintura y cadera
// 3) pose: baja los brazos (piel con pesos de MakeHuman, rotación de hombro, brazo y antebrazo)
// Ver scripts/build_avatar_assets.py para el formato de human.bin / human.json.
import * as THREE from "three";
import type { Body, HairStyle } from "./body";

type ArrDesc = { offset: number; length: number; type: string };
type ProxyDesc = {
  count: number; refs: ArrDesc; weights: ArrDesc; offsets: ArrDesc; map: ArrDesc; uv: ArrDesc; index: ArrDesc;
  scale: Record<"x" | "y" | "z", [number, number, number]>; texture: string;
};
type Manifest = {
  vertexCount: number;
  bodyVertexCount: number;
  positions: ArrDesc;
  body: { map: ArrDesc; uv: ArrDesc; index: ArrDesc };
  labels: ArrDesc;
  labelNames: string[];
  armWeights: { shoulder: ArrDesc; arm: ArrDesc; fore: ArrDesc };
  joints: Record<string, number[]>;
  rulers: Record<string, number[]>;
  targets: Record<string, { index: ArrDesc; delta: ArrDesc }>;
  deltaScale: number;
  proxies: Record<string, ProxyDesc>;
};

export const BASE_URL = "/models/human/";

export const LABEL = { torso: 0, head: 1, upperarm: 2, forearm: 3, hand: 4, thigh: 5, shin: 6, foot: 7 } as const;

export type Proxy = {
  count: number; refs: Uint16Array; weights: Float32Array; offsets: Float32Array;
  map: Uint16Array; uv: Float32Array; index: Uint16Array | Uint32Array;
  scale: ProxyDesc["scale"]; texture: string;
};

export type HumanAssets = {
  n: number; // vértices totales (cuerpo + helpers)
  bodyN: number;
  base: Float32Array;
  bodyMap: Uint16Array;
  bodyUv: Float32Array;
  bodyIndex: Uint16Array;
  labels: Uint8Array;
  wShoulder: Uint8Array;
  wArm: Uint8Array;
  wFore: Uint8Array;
  joints: Record<string, number[]>;
  rulers: Record<string, number[]>;
  targets: Record<string, { index: Uint16Array; delta: Int16Array }>;
  deltaScale: number;
  proxies: Record<string, Proxy>;
  crotch: number; // vértice de la entrepierna (el más bajo de la línea media del tronco)
};

const CTOR = { float32: Float32Array, uint16: Uint16Array, uint32: Uint32Array, uint8: Uint8Array, int16: Int16Array } as const;

let loading: Promise<HumanAssets> | null = null;

/** Descarga (una sola vez) la malla y los targets. */
export function loadHuman(): Promise<HumanAssets> {
  loading ??= (async () => {
    const [man, bin] = await Promise.all([
      fetch(`${BASE_URL}human.json`).then((r) => r.json() as Promise<Manifest>),
      fetch(`${BASE_URL}human.bin`).then((r) => r.arrayBuffer()),
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const view = (d: ArrDesc): any => new CTOR[d.type as keyof typeof CTOR](bin, d.offset, d.length);
    const targets: HumanAssets["targets"] = {};
    for (const [k, t] of Object.entries(man.targets)) targets[k] = { index: view(t.index), delta: view(t.delta) };
    const proxies: HumanAssets["proxies"] = {};
    for (const [k, p] of Object.entries(man.proxies)) {
      proxies[k] = {
        count: p.count, refs: view(p.refs), weights: view(p.weights), offsets: view(p.offsets),
        map: view(p.map), uv: view(p.uv), index: view(p.index), scale: p.scale, texture: p.texture,
      };
    }
    const base: Float32Array = view(man.positions);
    let crotch = 0, low = Infinity;
    for (let i = 0; i < man.bodyVertexCount; i++) {
      const x = base[i * 3], y = base[i * 3 + 1];
      if (Math.abs(x) < 0.02 && y > -2 && y < 1.5 && y < low) { low = y; crotch = i; }
    }
    return {
      n: man.vertexCount, bodyN: man.bodyVertexCount, base,
      bodyMap: view(man.body.map), bodyUv: view(man.body.uv), bodyIndex: view(man.body.index),
      labels: view(man.labels),
      wShoulder: view(man.armWeights.shoulder), wArm: view(man.armWeights.arm), wFore: view(man.armWeights.fore),
      joints: man.joints, rulers: man.rulers, targets, deltaScale: man.deltaScale, proxies, crotch,
    };
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

// ---------------------------------------------------------------------------------------------
// Medición sobre la malla

/** Perímetro de la envolvente convexa (como una cinta de medir) de los puntos en el plano XZ. */
export function hullPerimeter(pts: [number, number][]): number {
  const h = convexHull(pts);
  let p = 0;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    p += Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  return p;
}

export function convexHull(input: [number, number][]): [number, number][] {
  const pts = [...input].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [], upper: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function bodyHeight(A: HumanAssets, p: Float32Array) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < A.bodyN; i++) {
    const y = p[i * 3 + 1];
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  return { lo, hi, h: hi - lo };
}

function rulerCirc(A: HumanAssets, p: Float32Array, name: string) {
  return hullPerimeter(A.rulers[name].map((i) => [p[i * 3], p[i * 3 + 2]] as [number, number]));
}

/** Contorno del abdomen: envolvente del tronco a la altura del ombligo (30 % de la cintura a la cadera). */
function bellyCirc(A: HumanAssets, p: Float32Array) {
  const yW = A.rulers.waist.reduce((s, i) => s + p[i * 3 + 1], 0) / A.rulers.waist.length;
  const yH = A.rulers.hips.reduce((s, i) => s + p[i * 3 + 1], 0) / A.rulers.hips.length;
  const y = yW + (yH - yW) * 0.3, band = Math.abs(yW - yH) * 0.08;
  const pts: [number, number][] = [];
  for (let i = 0; i < A.bodyN; i++) {
    if (A.labels[i] === LABEL.torso && Math.abs(p[i * 3 + 1] - y) < band) pts.push([p[i * 3], p[i * 3 + 2]]);
  }
  return hullPerimeter(pts);
}

export function jointOf(A: HumanAssets, p: Float32Array, name: string): THREE.Vector3 {
  const idx = A.joints[name];
  const v = new THREE.Vector3();
  for (const i of idx) v.add(new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
  return v.divideScalar(idx.length);
}

// ---------------------------------------------------------------------------------------------
// Forma

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function compose(A: HumanAssets, weights: Map<string, number>, out: Float32Array) {
  out.set(A.base);
  for (const [name, w] of weights) {
    if (!w) continue;
    const t = A.targets[name];
    const s = w * A.deltaScale;
    const { index, delta } = t;
    for (let k = 0; k < index.length; k++) {
      const v = index[k] * 3;
      out[v] += delta[k * 3] * s;
      out[v + 1] += delta[k * 3 + 1] * s;
      out[v + 2] += delta[k * 3 + 2] * s;
    }
  }
}

/** Pesos de targets "macro" a partir del sexo y las medidas (antes del ajuste fino). */
function macroWeights(b: Body): Map<string, number> {
  const f = b.sex === "female";
  const g = f ? "female" : "male";
  const w = new Map<string, number>();
  // Mezcla étnica aproximada de la población peruana
  w.set(`asian-${g}-young`, 0.45);
  w.set(`caucasian-${g}-young`, 0.4);
  w.set(`african-${g}-young`, 0.15);
  // Peso: con el peso real (IMC) si lo hay; si no, por la relación cintura/estatura
  const bmi = b.weight ? b.weight / (b.height / 100) ** 2 : 23 + (b.waist / b.height - (f ? 0.5 : 0.52)) * 60;
  const weight = clamp(0.5 + (bmi - 23) / 16, 0, 1);
  w.set(`universal-${g}-young-averagemuscle-minweight`, Math.max(0, (0.5 - weight) * 2));
  w.set(`universal-${g}-young-averagemuscle-maxweight`, Math.max(0, (weight - 0.5) * 2));
  if (!f) w.set("universal-male-young-maxmuscle-averageweight", 0.25);
  if (f) {
    const cup = clamp(0.5 + (b.chest - b.waist - 12) / 24, 0, 1);
    w.set("female-young-averagemuscle-averageweight-maxcup-averagefirmness", Math.max(0, (cup - 0.5) * 2));
    w.set("female-young-averagemuscle-averageweight-mincup-averagefirmness", Math.max(0, (0.5 - cup) * 2));
    w.set("buttocks-volume-incr", 0.3);
  }
  return w;
}

export type Shape = {
  pos: Float32Array; // posiciones finales (m), pies en y=0, posadas
  H: number;
  /** Medidas logradas en la malla (cm), para verificar el ajuste. */
  achieved: Record<"height" | "inseam" | "shoulder" | "chest" | "waist" | "belly" | "hip", number>;
};

/** Deforma la malla hasta las medidas del cuerpo y la posa con los brazos abajo. */
export function shapeHuman(A: HumanAssets, b: Body): Shape {
  const weights = macroWeights(b);
  const p = new Float32Array(A.n * 3);
  compose(A, weights, p);

  // Medidas en cm sobre la malla escalada a la estatura
  const cm = (dm: number) => (dm * b.height) / bodyHeight(A, p).h;
  const measures: { name: string; get: () => number; target: number }[] = [
    {
      name: "measure-upperleg-height",
      get: () => {
        const { lo, h } = bodyHeight(A, p);
        return ((p[A.crotch * 3 + 1] - lo) / h) * b.height;
      },
      target: b.inseam,
    },
    { name: "measure-shoulder-dist", get: () => cm(2 * Math.abs(p[8274 * 3])), target: b.shoulder },
    { name: "measure-bust-circ", get: () => cm(rulerCirc(A, p, "bust")), target: b.chest },
    { name: "measure-waist-circ", get: () => cm(rulerCirc(A, p, "waist")), target: b.waist },
    // Abdomen: contorno a la altura del ombligo (entre cintura y cadera), ajustado con el target de barriga
    { name: "stomach-pregnant", get: () => cm(bellyCirc(A, p)), target: b.belly ?? b.waist * 1.03 },
    { name: "measure-hips-circ", get: () => cm(rulerCirc(A, p, "hips")), target: b.hip },
  ];
  const setW = (name: string, v: number) => {
    weights.set(`${name}-decr`, Math.max(0, -v));
    weights.set(`${name}-incr`, Math.max(0, v));
    // el largo de la pierna se reparte entre muslo y pantorrilla
    if (name === "measure-upperleg-height") {
      weights.set("measure-lowerleg-height-decr", Math.max(0, -v));
      weights.set("measure-lowerleg-height-incr", Math.max(0, v));
    }
    compose(A, weights, p);
  };
  const cur = new Map<string, number>();
  for (let pass = 0; pass < 2; pass++) {
    for (const m of measures) {
      let w0 = cur.get(m.name) ?? 0;
      let m0 = m.get();
      if (Math.abs(m0 - m.target) < 0.3) continue;
      let w1 = clamp(w0 + (m0 < m.target ? 0.4 : -0.4), -1.5, 1.5);
      setW(m.name, w1);
      let m1 = m.get();
      for (let it = 0; it < 4 && Math.abs(m1 - m.target) > 0.3 && Math.abs(m1 - m0) > 1e-4; it++) {
        const w2 = clamp(w1 + ((m.target - m1) * (w1 - w0)) / (m1 - m0), -1.5, 1.5);
        w0 = w1; m0 = m1; w1 = w2;
        setW(m.name, w1);
        m1 = m.get();
      }
      cur.set(m.name, w1);
    }
  }

  const achieved = {
    height: b.height,
    inseam: measures[0].get(), shoulder: measures[1].get(), chest: measures[2].get(),
    waist: measures[3].get(), belly: measures[4].get(), hip: measures[5].get(),
  };

  // Escala a metros, pies en el piso
  const { lo, h } = bodyHeight(A, p);
  const k = b.height / 100 / h;
  for (let i = 0; i < A.n; i++) {
    p[i * 3] *= k;
    p[i * 3 + 1] = (p[i * 3 + 1] - lo) * k;
    p[i * 3 + 2] *= k;
  }
  poseArms(A, p, b);
  return { pos: p, H: b.height / 100, achieved };
}

// ---------------------------------------------------------------------------------------------
// Pose

const ARM_OUT = THREE.MathUtils.degToRad(11); // separación del brazo respecto a la vertical
const ELBOW_BEND = THREE.MathUtils.degToRad(10); // antebrazo apenas hacia adelante

export type ArmPose = { S: THREE.Vector3; E: THREE.Vector3; rArm: THREE.Quaternion; rHalf: THREE.Quaternion; rFore: THREE.Quaternion; E2: THREE.Vector3 };

/** Rotaciones del brazo izquierdo (x > 0); el derecho es su espejo. */
export function armPose(A: HumanAssets, p: Float32Array, b: Body): ArmPose {
  const S = jointOf(A, p, "upperarm01.L____head");
  const E = jointOf(A, p, "lowerarm01.L____head");
  const W = jointOf(A, p, "wrist.L____head");
  // Brazos un poco más abiertos en cuerpos de cadera ancha, para no atravesarla
  const out = ARM_OUT + clamp((b.hip - b.chest) / 200, 0, 0.06);
  const upDir = new THREE.Vector3(Math.sin(out), -Math.cos(out), 0);
  const rArm = new THREE.Quaternion().setFromUnitVectors(E.clone().sub(S).normalize(), upDir);
  const E2 = E.clone().sub(S).applyQuaternion(rArm).add(S);
  const W2 = W.clone().sub(S).applyQuaternion(rArm).add(S);
  const foreDir = upDir.clone().multiplyScalar(Math.cos(ELBOW_BEND)).add(new THREE.Vector3(0, 0, Math.sin(ELBOW_BEND))).normalize();
  const rFore = new THREE.Quaternion().setFromUnitVectors(W2.clone().sub(E2).normalize(), foreDir);
  const rHalf = new THREE.Quaternion().slerp(rArm, 0.5);
  return { S, E, rArm, rHalf, rFore, E2 };
}

function poseArms(A: HumanAssets, p: Float32Array, b: Body) {
  const { S, rArm, rHalf, rFore, E2 } = armPose(A, p, b);
  const v = new THREE.Vector3(), t = new THREE.Vector3(), acc = new THREE.Vector3();
  for (let i = 0; i < A.bodyN; i++) {
    const ws = A.wShoulder[i] / 255, wa = A.wArm[i] / 255, wf = A.wFore[i] / 255;
    if (ws + wa === 0) continue;
    const side = p[i * 3] < 0 ? -1 : 1;
    v.set(p[i * 3] * side, p[i * 3 + 1], p[i * 3 + 2]);
    acc.copy(v).multiplyScalar(1 - ws - wa);
    if (ws) acc.addScaledVector(t.copy(v).sub(S).applyQuaternion(rHalf).add(S), ws);
    t.copy(v).sub(S).applyQuaternion(rArm).add(S); // brazo rotado
    if (wa - wf > 0) acc.addScaledVector(t, wa - wf);
    if (wf) acc.addScaledVector(t.sub(E2).applyQuaternion(rFore).add(E2), wf);
    p[i * 3] = acc.x * side;
    p[i * 3 + 1] = acc.y;
    p[i * 3 + 2] = acc.z;
  }
  // Los helpers de las articulaciones del brazo siguen al brazo (para ubicar mangas)
  for (const [name, idx] of Object.entries(A.joints)) {
    const fore = name.startsWith("wrist") ? 1 : 0;
    const arm = name.startsWith("lowerarm") || fore ? 1 : 0;
    if (!arm) continue;
    for (const i of idx) {
      const side = p[i * 3] < 0 ? -1 : 1;
      t.set(p[i * 3] * side, p[i * 3 + 1], p[i * 3 + 2]).sub(S).applyQuaternion(rArm).add(S);
      if (fore) t.sub(E2).applyQuaternion(rFore).add(E2);
      p[i * 3] = t.x * side;
      p[i * 3 + 1] = t.y;
      p[i * 3 + 2] = t.z;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Geometrías para dibujar

/** Normales suaves calculadas sobre la topología original (sin cortes en las costuras UV). */
function smoothNormals(A: HumanAssets, p: Float32Array): Float32Array {
  const n = new Float32Array(A.bodyN * 3);
  const { bodyIndex: idx, bodyMap: map } = A;
  for (let f = 0; f < idx.length; f += 3) {
    const a = map[idx[f]] * 3, b = map[idx[f + 1]] * 3, c = map[idx[f + 2]] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { n[o] += nx; n[o + 1] += ny; n[o + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

export function bodyGeometry(A: HumanAssets, s: Shape): { geometry: THREE.BufferGeometry; normals: Float32Array } {
  const normals = smoothNormals(A, s.pos);
  const m = A.bodyMap.length;
  const pos = new Float32Array(m * 3), nor = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) {
    const v = A.bodyMap[i] * 3;
    pos.set(s.pos.subarray(v, v + 3), i * 3);
    nor.set(normals.subarray(v, v + 3), i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(A.bodyUv, 2));
  g.setIndex(new THREE.BufferAttribute(A.bodyIndex, 1));
  g.computeBoundingSphere();
  return { geometry: g, normals };
}

/** Ajusta un proxy (cabello, ojos, cejas…) a la malla deformada, como hace MakeHuman. */
export function proxyGeometry(A: HumanAssets, s: Shape, name: string): THREE.BufferGeometry {
  const P = A.proxies[name];
  const p = s.pos;
  const sc = (["x", "y", "z"] as const).map((ax, k) => {
    const [i, j, ref] = P.scale[ax];
    return Math.abs(p[i * 3 + k] - p[j * 3 + k]) / ref;
  });
  const fitted = new Float32Array(P.count * 3);
  for (let v = 0; v < P.count; v++) {
    for (let k = 0; k < 3; k++) {
      let x = 0;
      for (let r = 0; r < 3; r++) x += P.weights[v * 3 + r] * p[P.refs[v * 3 + r] * 3 + k];
      fitted[v * 3 + k] = x + P.offsets[v * 3 + k] * sc[k];
    }
  }
  const m = P.map.length;
  const pos = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) pos.set(fitted.subarray(P.map[i] * 3, P.map[i] * 3 + 3), i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(P.uv, 2));
  g.setIndex(new THREE.BufferAttribute(P.index, 1));
  g.computeVertexNormals();
  return g;
}

export const HAIR_PROXY: Record<HairStyle, string | null> = {
  short: "hair_short", long: "hair_long", bun: "hair_bun", none: null,
};
