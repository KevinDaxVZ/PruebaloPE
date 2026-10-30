// Avatar sentado (usa silla de ruedas): dobla cadera y rodillas 90°. Las dos piernas giran igual alrededor de un eje
// paralelo a x, así que el giro solo depende de (y, z): sirve tal cual para la pierna derecha (espejo en x) y para la
// ropa y los zapatos, que se arman sobre el cuerpo de pie y después se doblan con la misma función.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { jointOf, LABEL, type HumanAssets, type Shape } from "./human";

type Joints = { hipY: number; hipZ: number; kneeY: number; kneeZ: number };

export type Seat = Joints & {
  drop: number; // cuánto baja todo para que los pies queden sobre el apoyapiés
  // Silla, ya en coordenadas del piso: alto del cojín, z del respaldo y del borde delantero, medio ancho del asiento
  top: number; back: number; front: number; half: number;
  foot: { y: number; z0: number; z1: number }; // apoyapiés
  height: number; // alto de la cabeza sentado (para encuadrar)
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// Zonas de transición del giro (m): arriba no gira nada, abajo gira completo
const HIP = [0.03, -0.09] as const;
const KNEE = [0.04, -0.05] as const;
const FOOTREST = 0.08; // alto del apoyapiés sobre el piso

/** Posición sentada de un punto (y, z) de la pose de pie, antes de bajarlo. */
function seatYZ(j: Joints, y0: number, z0: number): [number, number] {
  let y = y0, z = z0;
  // Rodilla: la pantorrilla gira hacia atrás…
  const wk = smooth(j.kneeY + KNEE[0], j.kneeY + KNEE[1], y0);
  if (wk > 0) {
    const a = (Math.PI / 2) * wk, c = Math.cos(a), s = Math.sin(a);
    const dy = y - j.kneeY, dz = z - j.kneeZ;
    y = j.kneeY + dy * c - dz * s;
    z = j.kneeZ + dy * s + dz * c;
  }
  // …y la cadera lleva el muslo hacia adelante: el muslo queda horizontal y la pantorrilla vuelve a la vertical
  const wh = smooth(j.hipY + HIP[0], j.hipY + HIP[1], y0);
  if (wh > 0) {
    const a = (-Math.PI / 2) * wh, c = Math.cos(a), s = Math.sin(a);
    const dy = y - j.hipY, dz = z - j.hipZ;
    y = j.hipY + dy * c - dz * s;
    z = j.hipZ + dy * s + dz * c;
  }
  return [y, z];
}

/** Sienta un arreglo de posiciones (x, y, z…) en su lugar. Devuelve el mismo arreglo. */
export function seatPositions(j: Joints, p: Float32Array): Float32Array {
  for (let i = 0; i < p.length; i += 3) {
    const [y, z] = seatYZ(j, p[i + 1], p[i + 2]);
    p[i + 1] = y;
    p[i + 2] = z;
  }
  return p;
}

/**
 * Cierra el anillo de abajo de una malla hecha con loft (un abanico). De pie la entrepierna del pantalón mira al
 * piso y no se ve; sentado queda de frente entre los muslos, así que hace falta el fondo (la costura del tiro).
 */
function capBottom(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute("position"), uv = g.getAttribute("uv");
  const y = p.getY(0);
  let n = 0, cx = 0, cz = 0;
  while (n < p.count && p.getY(n) === y) { cx += p.getX(n); cz += p.getZ(n); n++; }
  const pos = [cx / n, y, cz / n], tex = [0, y], idx: number[] = [];
  for (let i = 0; i < n; i++) { pos.push(p.getX(i), y, p.getZ(i)); tex.push(uv.getX(i), uv.getY(i)); }
  for (let i = 1; i < n; i++) idx.push(0, i, i + 1);
  const cap = new THREE.BufferGeometry();
  cap.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  cap.setAttribute("uv", new THREE.Float32BufferAttribute(tex, 2));
  cap.setIndex(idx);
  const base = g.clone();
  base.deleteAttribute("normal");
  const out = mergeGeometries([base, cap]) ?? g.clone();
  base.dispose();
  cap.dispose();
  return out;
}

/**
 * Copia sentada de una malla. frame: matriz de la malla al cuerpo (las mangas se arman en el eje del brazo).
 * cap: cerrar el borde de abajo (parte alta del pantalón o short).
 */
export function seatGeometry(j: Joints, g: THREE.BufferGeometry, frame?: THREE.Matrix4, cap = false): THREE.BufferGeometry {
  const out = cap ? capBottom(g) : g.clone();
  const pos = out.getAttribute("position") as THREE.BufferAttribute;
  const inv = frame ? frame.clone().invert() : null;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (frame) v.applyMatrix4(frame);
    const [y, z] = seatYZ(j, v.y, v.z);
    v.y = y;
    v.z = z;
    if (inv) v.applyMatrix4(inv);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  out.computeVertexNormals();
  return out;
}

/** Medidas del cuerpo sentado y de la silla que le corresponde. */
export function seatFor(A: HumanAssets, s: Shape): Seat {
  const hip = jointOf(A, s.pos, "upperleg01.L____head");
  const knee = jointOf(A, s.pos, "lowerleg01.L____head");
  const j: Joints = { hipY: hip.y, hipZ: hip.z, kneeY: knee.y, kneeZ: knee.z };
  const p = seatPositions(j, s.pos.slice(0, A.bodyN * 3));
  const lab = A.labels;
  const thighLen = hip.y - knee.y;
  const [, kneeZ] = seatYZ(j, knee.y, knee.z);

  let sole = Infinity, head = -Infinity, top = Infinity, half = 0, fz0 = Infinity, fz1 = -Infinity;
  for (let i = 0; i < A.bodyN; i++) {
    const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], l = lab[i];
    sole = Math.min(sole, y);
    head = Math.max(head, y);
    if (l === LABEL.thigh) half = Math.max(half, Math.abs(x));
    if (l === LABEL.foot) { fz0 = Math.min(fz0, z); fz1 = Math.max(fz1, z); }
    // Cojín: lo más bajo de nalgas y muslos en la mitad de atrás del muslo
    if ((l === LABEL.torso || l === LABEL.thigh) && z < j.hipZ + thighLen * 0.5) top = Math.min(top, y);
  }
  let back = Infinity;
  for (let i = 0; i < A.bodyN; i++) {
    const y = p[i * 3 + 1];
    if (lab[i] === LABEL.torso && y > top && y < top + 0.3) back = Math.min(back, p[i * 3 + 2]);
  }
  const drop = sole - FOOTREST;
  return {
    ...j, drop,
    top: top + 0.012 - drop, // el cojín se hunde un poco
    back: back - 0.006, front: kneeZ - 0.05, half: half + 0.02,
    foot: { y: FOOTREST, z0: fz0 - 0.02, z1: fz1 + 0.02 },
    height: head - drop,
  };
}
