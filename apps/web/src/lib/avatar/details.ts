// Detalles de diseño de cada prenda (cuellos, botoneras, cierres, bolsillos, pretinas, costuras, puños…),
// dibujados en una capa transparente que se pone sobre la malla 3D.
// Las UV de las prendas están en metros (u = recorrido del contorno desde el centro del frente, v = altura),
// así que cada detalle se dibuja a su tamaño real y queda en su lugar en cualquier talla.
// En u: 0 = centro del frente, +c/4 = costado izquierdo, +c/2 = centro de la espalda, −c/4 = costado derecho.
import * as THREE from "three";
import type { GarmentStyle } from "./fit";
import type { GarmentSpec, Rig } from "./geometry";

const PPM = 640; // píxeles por metro
const N1 = 65; // vértices por sección de un loft (N + 1)

type Draw = (ctx: CanvasRenderingContext2D, m: Mesh) => void;
/** Fila de un loft: altura, contorno, y u y x de cada vértice. */
type Row = { y: number; c: number; u: number[]; x: number[] };
/** Medidas de una malla de prenda: alto de cada fila y contorno en cada una. */
type Mesh = { y0: number; y1: number; circAt: (y: number) => number; rows: Row[] };

function meshInfo(geo: THREE.BufferGeometry): Mesh {
  const pos = geo.getAttribute("position"), uv = geo.getAttribute("uv");
  const rows: Row[] = [];
  for (let r = 0; (r + 1) * N1 <= pos.count; r++) {
    const u: number[] = [], x: number[] = [];
    for (let i = 0; i < N1; i++) { u.push(uv.getX(r * N1 + i)); x.push(pos.getX(r * N1 + i)); }
    // u va de −c/4 (i = 0) a 3c/4 (i = N): el contorno es la diferencia
    rows.push({ y: pos.getY(r * N1), c: u[N1 - 1] - u[0], u, x });
  }
  const ys = rows.map((r) => r.y);
  return {
    y0: Math.min(...ys), y1: Math.max(...ys),
    circAt: (y) => rows.reduce((best, r) => (Math.abs(r.y - y) < Math.abs(best.y - y) ? r : best), rows[0]).c,
    rows,
  };
}

/** Textura transparente en metros que cubre u ∈ [U0, U1] y la altura de la malla. */
function overlay(geo: THREE.BufferGeometry, draw: Draw, data = false): THREE.CanvasTexture {
  const m = meshInfo(geo);
  const U0 = -0.5, U1 = 1.3, V0 = m.y0 - 0.02, V1 = m.y1 + 0.02;
  const c = document.createElement("canvas");
  c.width = Math.ceil((U1 - U0) * PPM);
  c.height = Math.ceil((V1 - V0) * PPM);
  const ctx = c.getContext("2d")!;
  // coordenadas en metros, v hacia arriba
  ctx.setTransform(PPM, 0, 0, -PPM, -U0 * PPM, V1 * PPM);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  draw(ctx, m);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(1 / (U1 - U0), 1 / (V1 - V0));
  t.offset.set(-U0 / (U1 - U0), -V0 / (V1 - V0));
  return t;
}

// ---------------------------------------------------------------------------------------------
// Colores derivados de la tela

function tone(hex: string, k: number, a = 1) {
  const c = new THREE.Color(hex);
  // k < 1 oscurece; k > 1 aclara hacia el blanco
  const v = k < 1 ? [c.r * k, c.g * k, c.b * k] : [c.r + (1 - c.r) * (k - 1), c.g + (1 - c.g) * (k - 1), c.b + (1 - c.b) * (k - 1)];
  return `rgba(${v.map((x) => Math.round(Math.min(1, x) * 255)).join(",")},${a})`;
}
/** Luminancia: en telas muy oscuras los detalles se marcan aclarando en vez de oscurecer. */
const dark = (hex: string) => { const c = new THREE.Color(hex); return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b < 0.12; };
const shadeOf = (hex: string, a: number) => (dark(hex) ? tone(hex, 1.35, a) : tone(hex, 0.62, a));

type Style = { hex: string; thread: string; line: string; fill: (a: number) => string };
function style(spec: GarmentSpec, hex: string): Style {
  const denim = /jean|denim/i.test(spec.name);
  return {
    hex,
    thread: denim ? "rgba(214,160,72,0.95)" : shadeOf(hex, 0.75), // pespunte: mostaza en denim
    line: shadeOf(hex, 0.85),
    fill: (a) => shadeOf(hex, a),
  };
}

// ---------------------------------------------------------------------------------------------
// Primitivas (en metros)

function stitch(ctx: CanvasRenderingContext2D, s: Style, pts: [number, number][], width = 0.0012) {
  ctx.save();
  ctx.strokeStyle = s.thread;
  ctx.lineWidth = width;
  ctx.setLineDash([0.004, 0.0025]);
  ctx.beginPath();
  pts.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
  ctx.stroke();
  ctx.restore();
}
function seam(ctx: CanvasRenderingContext2D, s: Style, pts: [number, number][], width = 0.0018) {
  ctx.save();
  ctx.strokeStyle = s.line;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
  ctx.stroke();
  ctx.restore();
}
/** Banda horizontal (cuello, pretina, puño, basta) de u0 a u1; con `rib`, líneas verticales de tejido acanalado. */
function band(ctx: CanvasRenderingContext2D, s: Style, v0: number, v1: number, opts: { rib?: boolean; alpha?: number; stitchAt?: number[] } = {}) {
  ctx.fillStyle = s.fill(opts.alpha ?? 0.35);
  ctx.fillRect(-0.5, v0, 1.8, v1 - v0);
  if (opts.rib) {
    ctx.strokeStyle = s.fill(0.4);
    ctx.lineWidth = 0.0012;
    for (let u = -0.5; u < 1.3; u += 0.005) { ctx.beginPath(); ctx.moveTo(u, v0); ctx.lineTo(u, v1); ctx.stroke(); }
  }
  for (const v of opts.stitchAt ?? []) stitch(ctx, s, [[-0.5, v], [1.3, v]]);
}
function button(ctx: CanvasRenderingContext2D, u: number, v: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(29,34,53,0.45)";
  ctx.lineWidth = 0.0008;
  ctx.beginPath(); ctx.arc(u, v, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
function rect(ctx: CanvasRenderingContext2D, u0: number, v0: number, u1: number, v1: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.min(u0, u1), Math.min(v0, v1), Math.abs(u1 - u0), Math.abs(v1 - v0));
}

// ---------------------------------------------------------------------------------------------
// Prendas de arriba

function topDetails(spec: GarmentSpec, s: Style, rig: Rig): Draw {
  const name = spec.name;
  const shirt = /camisa|blusa/i.test(name);
  const knit = /chompa|chompa|su[eé]ter|alpaca|polera/i.test(name);
  return (ctx, m) => {
    const top = m.y1, hem = m.y0;
    if (shirt) {
      // Cuello camisero: dos puntas que bajan desde la base del cuello
      for (const k of [1, -1]) {
        ctx.fillStyle = tone(s.hex, dark(s.hex) ? 1.12 : 0.92);
        ctx.strokeStyle = s.line;
        ctx.lineWidth = 0.0016;
        ctx.beginPath();
        ctx.moveTo(0.004 * k, top - 0.012);
        ctx.lineTo(0.075 * k, top - 0.002);
        ctx.lineTo(0.05 * k, top - 0.075);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      band(ctx, s, top - 0.012, top + 0.02, { alpha: 0.25 });
      // Botonera
      seam(ctx, s, [[-0.017, hem], [-0.017, top - 0.03]]);
      seam(ctx, s, [[0.017, hem], [0.017, top - 0.03]]);
      for (let v = top - 0.06; v > hem + 0.04; v -= 0.085) button(ctx, 0, v, 0.0055, "#f3f1ea");
      // Bolsillo de pecho (lado izquierdo)
      const pv = rig.y.chest + 0.02;
      ctx.strokeStyle = s.line; ctx.lineWidth = 0.0016;
      ctx.strokeRect(0.05, pv, 0.1, 0.11);
      stitch(ctx, s, [[0.05, pv + 0.095], [0.15, pv + 0.095]]);
      stitch(ctx, s, [[-0.5, hem + 0.012], [1.3, hem + 0.012]]);
      return;
    }
    if (knit) {
      // Tejido: cuello, basta acanalada
      band(ctx, s, top - 0.02, top + 0.02, { rib: true, alpha: 0.3 });
      band(ctx, s, hem - 0.02, hem + 0.055, { rib: true, alpha: 0.3 });
      return;
    }
    // Polo: cuello acanalado, pespunte doble en la basta y costado
    band(ctx, s, top - 0.016, top + 0.02, { rib: true, alpha: 0.32 });
    stitch(ctx, s, [[-0.5, hem + 0.018], [1.3, hem + 0.018]]);
    stitch(ctx, s, [[-0.5, hem + 0.024], [1.3, hem + 0.024]]);
    for (const v of [rig.y.armpit]) {
      const c = m.circAt(v);
      for (const u of [c / 4, -c / 4]) seam(ctx, s, [[u, hem], [u, v]], 0.0014);
    }
  };
}

function jacketDetails(spec: GarmentSpec, s: Style, rig: Rig): Draw {
  const name = spec.name;
  const denim = /denim|jean/i.test(name);
  const blazer = /blazer|saco/i.test(name);
  return (ctx, m) => {
    const top = m.y1, hem = m.y0;
    if (blazer) {
      // Solapas en V hasta la cintura y dos botones
      const vb = rig.y.waist - 0.01;
      for (const k of [1, -1]) {
        ctx.fillStyle = tone(s.hex, dark(s.hex) ? 1.18 : 0.82);
        ctx.strokeStyle = s.line; ctx.lineWidth = 0.0016;
        ctx.beginPath();
        ctx.moveTo(0.012 * k, vb);
        ctx.lineTo(0.06 * k, top + 0.01);
        ctx.lineTo(0.1 * k, top - 0.02);
        ctx.lineTo(0.11 * k, rig.y.chest + 0.04);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      seam(ctx, s, [[0, vb], [0, hem]]);
      button(ctx, 0.012, vb - 0.02, 0.008, tone(s.hex, 0.5));
      button(ctx, 0.012, vb - 0.1, 0.008, tone(s.hex, 0.5));
      for (const k of [1, -1]) seam(ctx, s, [[0.07 * k, rig.y.hip + 0.03], [0.17 * k, rig.y.hip + 0.03]], 0.003);
      seam(ctx, s, [[0.06, rig.y.chest + 0.03], [0.14, rig.y.chest + 0.035]], 0.0025);
      return;
    }
    if (denim) {
      // Casaca de jean: botonera metálica, canesú, bolsillos de pecho con tapa, pretina y pespunte mostaza
      const metal = "#b6915a";
      seam(ctx, s, [[0.02, hem], [0.02, top - 0.01]]);
      stitch(ctx, s, [[0.026, hem], [0.026, top - 0.01]]);
      for (let v = top - 0.03; v > hem + 0.05; v -= 0.09) button(ctx, 0.002, v, 0.007, metal);
      const yoke = rig.y.chest + 0.12;
      seam(ctx, s, [[-0.5, yoke], [1.3, yoke]]);
      stitch(ctx, s, [[-0.5, yoke - 0.006], [1.3, yoke - 0.006]]);
      for (const k of [1, -1]) {
        const u0 = 0.05 * k, u1 = 0.15 * k, v1 = yoke - 0.02, v0 = v1 - 0.12;
        ctx.strokeStyle = s.line; ctx.lineWidth = 0.0018;
        ctx.strokeRect(Math.min(u0, u1), v0, 0.1, 0.12);
        rect(ctx, u0, v1, u1, v1 - 0.04, s.fill(0.2));
        stitch(ctx, s, [[u0, v1 - 0.04], [u1, v1 - 0.04]]);
        button(ctx, 0.1 * k, v1 - 0.03, 0.006, metal);
        // costuras verticales del frente
        seam(ctx, s, [[0.1 * k, hem + 0.06], [0.1 * k, v0]]);
        stitch(ctx, s, [[0.106 * k, hem + 0.06], [0.106 * k, v0]]);
      }
      band(ctx, s, hem - 0.01, hem + 0.06, { alpha: 0.18, stitchAt: [hem + 0.054, hem + 0.008] });
      return;
    }
    // Casaca con cierre: cuello alto, cierre central, bolsillos con cierre y pretina elástica
    band(ctx, s, top - 0.03, top + 0.02, { alpha: 0.3, stitchAt: [top - 0.026] });
    rect(ctx, -0.004, hem, 0.004, top, "rgba(20,22,30,0.85)");
    ctx.strokeStyle = "rgba(200,200,205,0.6)"; ctx.lineWidth = 0.0015;
    for (let v = hem + 0.003; v < top; v += 0.006) { ctx.beginPath(); ctx.moveTo(-0.003, v); ctx.lineTo(0.003, v); ctx.stroke(); }
    rect(ctx, -0.007, top - 0.05, 0.007, top - 0.02, "rgba(190,192,198,0.95)"); // tirador
    for (const k of [1, -1]) {
      const a: [number, number] = [0.07 * k, rig.y.waist - 0.02], b: [number, number] = [0.13 * k, rig.y.waist - 0.16];
      ctx.strokeStyle = "rgba(20,22,30,0.85)"; ctx.lineWidth = 0.004;
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
    }
    band(ctx, s, hem - 0.02, hem + 0.05, { rib: true, alpha: 0.3 });
  };
}

function dressDetails(spec: GarmentSpec, s: Style, rig: Rig): Draw {
  const st = spec.style ?? {};
  return (ctx, m) => {
    stitch(ctx, s, [[-0.5, m.y0 + 0.015], [1.3, m.y0 + 0.015]]);
    if (st.neckline === "collar") {
      // Vestido camisero: cuello con puntas, botonera hasta la cadera
      for (const k of [1, -1]) {
        ctx.fillStyle = tone(s.hex, dark(s.hex) ? 1.12 : 0.92);
        ctx.strokeStyle = s.line;
        ctx.lineWidth = 0.0016;
        ctx.beginPath();
        ctx.moveTo(0.004 * k, m.y1 - 0.012); ctx.lineTo(0.075 * k, m.y1 - 0.002); ctx.lineTo(0.05 * k, m.y1 - 0.075);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      band(ctx, s, m.y1 - 0.012, m.y1 + 0.02, { alpha: 0.25 });
      seam(ctx, s, [[-0.017, m.y0], [-0.017, m.y1 - 0.03]]);
      seam(ctx, s, [[0.017, m.y0], [0.017, m.y1 - 0.03]]);
      for (let v = m.y1 - 0.06; v > rig.y.hip - 0.12; v -= 0.085) button(ctx, 0, v, 0.0055, "#f3f1ea");
      return;
    }
    seam(ctx, s, [[-0.5, rig.y.waist], [1.3, rig.y.waist]], 0.0022);
    const b = hasStraps(st) ? bodice(st, rig, m) : null;
    if (b) {
      // Ribete del escote y la sisa (el hueco lo hace garmentCut)
      const cb = b.c, pts: [number, number][] = [];
      for (let u = -cb / 4 - 0.01; u <= (3 * cb) / 4 + 0.01; u += 0.004) pts.push([u, b.top(u <= cb / 2 ? u : u - cb) - 0.004]);
      stitch(ctx, s, pts);
    } else {
      band(ctx, s, m.y1 - 0.01, m.y1 + 0.02, { alpha: 0.3 });
      if (st.sleeves === "sleeveless") for (const h of armholes(rig, m, 0.006)) stitch(ctx, s, h.edge);
    }
    // cierre invisible en la espalda
    const c = m.circAt(rig.y.waist);
    seam(ctx, s, [[c / 2, rig.y.hip - 0.05], [c / 2, b ? b.top(c / 2) - 0.01 : m.y1]], 0.0016);
    if (st.slit) {
      const sl = slit(rig, m);
      stitch(ctx, s, [[sl.u - sl.half - 0.004, m.y0], [sl.u, sl.top - 0.004], [sl.u + sl.half + 0.004, m.y0]]);
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Recorte de vestidos (alphaMap: blanco = tela, negro = hueco): escote, sisas, tirantes y abertura

const hasStraps = (st: GarmentStyle) => st.sleeves === "straps" || st.sleeves === "tank";
const smooth = (t: number) => { const x = Math.min(Math.max(t, 0), 1); return x * x * (3 - 2 * x); };

/**
 * u donde la fila llega a |x| = xs, yendo desde el centro del frente (o de la espalda) hacia el costado
 * izquierdo; null si a esa altura el cuerpo es más angosto (ya se pasó por encima del hombro).
 */
function reachU(row: Row, xs: number, front: boolean): number | null {
  const N = N1 - 1, step = front ? 1 : -1;
  for (let k = 1, i = (front ? N / 4 : (3 * N) / 4) + step; k <= N / 4; k++, i += step) {
    const x0 = Math.abs(row.x[i - step]), x1 = Math.abs(row.x[i]);
    if (x1 >= xs) return row.u[i - step] + ((row.u[i] - row.u[i - step]) * (xs - x0)) / Math.max(x1 - x0, 1e-6);
  }
  return null;
}

const rowAt = (m: Mesh, y: number) => m.rows.reduce((best, r) => (Math.abs(r.y - y) < Math.abs(best.y - y) ? r : best));

/**
 * Borde superior del cuerpo del vestido según `a`, recorrido del contorno desde el centro del frente
 * (0 = frente, ±c/4 = costados, ±c/2 = espalda). Los tirantes van a |x| = xs del centro, en el frente y la
 * espalda: nacen en |a| = s (frente) y |a| = c/2 − sb (espalda).
 */
function bodice(st: GarmentStyle, rig: Rig, m: Mesh) {
  const y = rig.y;
  const fine = st.sleeves === "straps";
  const xs = fine ? 0.088 : 0.085; // centro del tirante, desde el centro del cuerpo
  const w = fine ? 0.011 : 0.045; // ancho del tirante
  const base = fine ? y.chest + 0.065 : y.armpit + 0.02; // altura donde nace el tirante
  const center = st.neckline === "v" ? (fine ? y.chest - 0.035 : y.chest + 0.02) : fine ? y.chest + 0.05 : y.chest - 0.01;
  const side = y.armpit - (fine ? 0.035 : 0.015);
  const back = fine ? y.armpit - 0.05 : y.armpit + 0.03;
  const c = m.circAt(y.armpit - 0.02);
  const s = reachU(rowAt(m, base), xs, true) ?? 0.08;
  const rb = rowAt(m, back);
  const sb = rb.c / 2 - (reachU(rb, xs, false) ?? rb.c / 2 - 0.085);
  const q = c / 4, bs = c / 2 - sb, sIn = s - w / 2; // el escote llega al borde interno del tirante
  const top = (signed: number) => {
    const a = Math.abs(signed);
    if (a <= sIn) {
      const t = a / sIn;
      return center + (base - center) * (st.neckline === "v" ? t : 1 - Math.sqrt(1 - t * t)); // V o escote redondo
    }
    if (a <= s) return base;
    if (a <= q) return base + (side - base) * smooth((a - s) / (q - s));
    if (a <= bs) return side + (back - side) * smooth((a - q) / (bs - q));
    return back;
  };
  return { top, c, xs, w, base, back };
}

/**
 * Sisas de un vestido sin mangas con los hombros cubiertos: el borde sale del costado bajo la axila y sube
 * en cuarto de elipse hasta |x| = 14 cm, de ahí recto hasta pasar sobre el hombro. Por cada sisa (2 lados ×
 * frente/espalda): `edge` es el borde y `side` la costura del costado, que cierra el hueco.
 */
function armholes(rig: Rig, m: Mesh, inset = 0) {
  const y0 = rig.y.armpit - 0.02, y1 = rig.y.shoulder, xo = 0.14;
  const xSide = Math.max(Math.abs(rowAt(m, y0).x[(N1 - 1) / 2]), xo + 0.005);
  const rx = xSide - xo, ry = Math.max(y1 - y0, 0.02);
  const xCut = (y: number) => (y >= y1 ? xo : xSide - rx * Math.sqrt(Math.max(0, 1 - ((y1 - y) / ry) ** 2)));
  const out: { edge: [number, number][]; side: [number, number][] }[] = [];
  for (const front of [true, false]) {
    const edge: [number, number, number][] = [], side: [number, number, number][] = [];
    for (const row of m.rows) {
      if (row.y < y0) continue;
      const us = row.u[(N1 - 1) / 2], u = reachU(row, xCut(row.y), front);
      side.push([us, row.y, row.c]);
      edge.push(u == null ? [us, row.y, row.c] : [u + (front ? -inset : inset), row.y, row.c]);
      if (u == null) break; // ya pasó por encima del hombro
    }
    for (const mirror of [false, true]) {
      const f = ([u, v, c]: [number, number, number]): [number, number] => [!mirror ? u : front ? -u : c - u, v];
      out.push({ edge: edge.map(f), side: side.map(f) });
    }
  }
  return out;
}

/** Abertura de la falda: al frente, sobre la pierna izquierda, del ruedo a medio muslo. */
const slit = (rig: Rig, m: Mesh) => ({ u: 0.075, half: 0.045, top: Math.max(m.y0 + 0.1, rig.y.knee + (rig.y.hip - rig.y.knee) * 0.55) });

export function garmentCut(spec: GarmentSpec, rig: Rig, geo?: THREE.BufferGeometry): THREE.Texture | null {
  const st = spec.style;
  if (spec.kind !== "dress" || !geo || !st || (!hasStraps(st) && st.sleeves !== "sleeveless" && !st.slit)) return null;
  return overlay(geo, (ctx, m) => {
    ctx.fillStyle = "#fff";
    ctx.fillRect(-0.5, m.y0 - 0.05, 1.8, m.y1 - m.y0 + 0.1);
    ctx.fillStyle = "#000";
    if (hasStraps(st)) {
      const b = bodice(st, rig, m), cb = b.c;
      ctx.beginPath();
      ctx.moveTo(-0.5, m.y1 + 0.05);
      for (let u = -0.5; u <= 1.3; u += 0.004) {
        const a = u < -cb / 4 ? u + cb : u <= cb / 2 ? u : u - cb; // u fuera de [−c/4, 3c/4] no existe en la malla
        ctx.lineTo(u, b.top(a));
      }
      ctx.lineTo(1.3, m.y1 + 0.05);
      ctx.closePath();
      ctx.fill();
      // Tirantes: suben a |x| = xs hasta la fila donde el cuerpo ya es más angosto (encima del hombro),
      // ahí se juntan el de adelante y el de atrás en el costado de la malla
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = b.w;
      for (const front of [true, false]) {
        const pts: [number, number, number][] = [];
        for (const row of m.rows) {
          if (row.y < (front ? b.base : b.back) - 0.015) continue;
          const u = reachU(row, b.xs, front);
          pts.push([u ?? row.u[(N1 - 1) / 2], row.y, row.c]);
          if (u == null) break;
        }
        // lado izquierdo tal cual; el derecho es el espejo (a → −a)
        for (const mirror of [false, true]) {
          ctx.beginPath();
          pts.forEach(([u, v, c], i) => {
            const x = !mirror ? u : front ? -u : c - u;
            if (i) ctx.lineTo(x, v); else ctx.moveTo(x, v);
          });
          ctx.stroke();
        }
      }
    }
    if (st.sleeves === "sleeveless") {
      for (const h of armholes(rig, m)) {
        ctx.beginPath();
        [...h.edge, ...h.side.reverse()].forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
        ctx.closePath();
        ctx.fill();
      }
    }
    if (st.slit) {
      const sl = slit(rig, m);
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.moveTo(sl.u - sl.half, m.y0 - 0.05); ctx.lineTo(sl.u - sl.half, m.y0);
      ctx.lineTo(sl.u, sl.top); ctx.lineTo(sl.u + sl.half, m.y0); ctx.lineTo(sl.u + sl.half, m.y0 - 0.05);
      ctx.closePath();
      ctx.fill();
    }
  }, true);
}

function skirtDetails(spec: GarmentSpec, s: Style): Draw {
  const pleat = /plisad/i.test(spec.name) ? 0.03 : /tablead/i.test(spec.name) ? 0.075 : 0;
  return (ctx, m) => {
    band(ctx, s, m.y1 - 0.035, m.y1 + 0.02, { alpha: 0.28, stitchAt: [m.y1 - 0.031] });
    if (pleat) {
      // Pliegues repartidos por fracción del contorno (la falda se abre hacia el ruedo: así no se tuercen)
      const vt = m.y1 - 0.035, count = Math.max(8, Math.round(m.circAt(vt) / pleat));
      const vs = Array.from({ length: 25 }, (_, i) => m.y0 + ((vt - m.y0) * i) / 24);
      for (let p = 0; p < count; p++) {
        const at = (f: number) => vs.map((v) => [f * m.circAt(v) - m.circAt(v) / 4, v] as [number, number]);
        const a = at(p / count), b = at((p + 0.3) / count);
        ctx.fillStyle = s.fill(0.16);
        ctx.beginPath();
        a.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
        [...b].reverse().forEach(([u, v]) => ctx.lineTo(u, v));
        ctx.closePath();
        ctx.fill();
        seam(ctx, s, a, 0.0012);
      }
    }
    stitch(ctx, s, [[-0.5, m.y0 + 0.015], [1.3, m.y0 + 0.015]]);
  };
}

/** Pantalón y short (pelvis): pretina con pasadores, bragueta, bolsillos delanteros y traseros. */
function pantsDetails(spec: GarmentSpec, s: Style): Draw {
  const denim = /jean|denim/i.test(spec.name);
  return (ctx, m) => {
    const top = m.y1, wb = top - 0.04;
    const c = m.circAt(wb - 0.05);
    band(ctx, s, wb, top + 0.02, { alpha: 0.22, stitchAt: [wb + 0.004, top - 0.004] });
    // pasadores
    for (const u of [0.08, -0.08, c / 4 - 0.01, -c / 4 + 0.01, c / 2 - 0.06, c / 2 + 0.06, c / 2]) {
      rect(ctx, u - 0.005, wb - 0.006, u + 0.005, top + 0.002, s.fill(0.45));
    }
    if (denim) button(ctx, 0, wb + 0.02, 0.008, "#b6915a"); // botón metálico
    // bragueta (en J)
    seam(ctx, s, [[0, wb], [0, wb - 0.17]]);
    stitch(ctx, s, [[0.035, wb], [0.035, wb - 0.14], [0.02, wb - 0.17], [0.002, wb - 0.175]]);
    // bolsillos delanteros: abertura curva hasta el costado
    for (const k of [1, -1]) {
      const pts: [number, number][] = [];
      for (let t = 0; t <= 1.0001; t += 0.1) pts.push([k * (0.085 + (c / 4 - 0.1) * Math.sin((t * Math.PI) / 2)), wb - 0.11 * (1 - Math.cos((t * Math.PI) / 2))]);
      seam(ctx, s, [[k * 0.085, wb], ...pts.map(([u, v]) => [u, v - (pts[0][1] - wb)] as [number, number])]);
      stitch(ctx, s, pts.map(([u, v]) => [u + k * 0.006, v - 0.006 - (pts[0][1] - wb)] as [number, number]));
    }
    if (denim) {
      // relojera
      ctx.strokeStyle = s.line; ctx.lineWidth = 0.0014;
      ctx.strokeRect(0.1, wb - 0.06, 0.045, 0.05);
    }
    // bolsillos traseros (pentágono con pespunte)
    for (const k of [1, -1]) {
      const u = c / 2 + k * 0.085, v0 = wb - 0.05;
      const poly: [number, number][] = [[u - 0.065, v0], [u + 0.065, v0], [u + 0.06, v0 - 0.12], [u, v0 - 0.145], [u - 0.06, v0 - 0.12], [u - 0.065, v0]];
      seam(ctx, s, poly);
      stitch(ctx, s, poly.map(([pu, pv]) => [u + (pu - u) * 0.9, v0 + (pv - v0) * 0.92 - 0.005] as [number, number]));
      if (denim) stitch(ctx, s, [[u - 0.04, v0 - 0.06], [u, v0 - 0.08], [u + 0.04, v0 - 0.06]]);
    }
    // canesú trasero y costura central
    seam(ctx, s, [[c / 2 - 0.2, wb - 0.02], [c / 2, wb - 0.06], [c / 2 + 0.2, wb - 0.02]]);
    seam(ctx, s, [[c / 2, wb - 0.06], [c / 2, m.y0]]);
  };
}

/** Perneras: costuras de costado y entrepierna, pespunte de la basta. */
function legDetails(spec: GarmentSpec, s: Style): Draw {
  const denim = /jean|denim/i.test(spec.name);
  return (ctx, m) => {
    const c = m.circAt((m.y0 + m.y1) / 2);
    seam(ctx, s, [[c / 4, m.y0], [c / 4, m.y1]], 0.0016);
    seam(ctx, s, [[-c / 4, m.y0], [-c / 4, m.y1]], 0.0014);
    if (denim) stitch(ctx, s, [[-c / 4 + 0.005, m.y0], [-c / 4 + 0.005, m.y1]]);
    band(ctx, s, m.y0 - 0.01, m.y0 + 0.018, { alpha: denim ? 0.15 : 0.1, stitchAt: [m.y0 + 0.014] });
    if (!denim) seam(ctx, s, [[0, m.y0 + 0.05], [0, m.y1]], 0.0012); // raya del pantalón de vestir
  };
}

/** Mangas: puño en mangas largas (casaca, camisa, chompa) o pespunte de basta en mangas cortas. */
function sleeveDetails(spec: GarmentSpec, s: Style): Draw {
  const knit = /chompa|su[eé]ter|alpaca|polera/i.test(spec.name);
  const shirt = /camisa|blusa/i.test(spec.name) || spec.style?.neckline === "collar";
  return (ctx, m) => {
    const end = m.y0;
    if (spec.sleeve === "long") {
      const h = shirt ? 0.06 : 0.055;
      band(ctx, s, end - 0.01, end + h, { rib: knit || spec.kind === "jacket" && !/denim|jean|blazer/i.test(spec.name), alpha: 0.28, stitchAt: [end + h - 0.004] });
      if (shirt || /denim|jean/i.test(spec.name)) button(ctx, 0.03, end + h / 2, 0.005, shirt ? "#f3f1ea" : "#b6915a");
    } else {
      stitch(ctx, s, [[-0.5, end + 0.016], [1.3, end + 0.016]]);
    }
  };
}

/** `cut`: recorte del torso (alphaMap) para escotes, tirantes y aberturas. */
export type GarmentDetailTextures = { torso?: THREE.Texture; sleeve?: THREE.Texture; leg?: THREE.Texture; cut?: THREE.Texture };

/** Capas de detalle de una prenda ya armada (null para ropa interior, gorras y zapatillas). */
export function garmentDetails(spec: GarmentSpec, hex: string, rig: Rig, geo: { torso?: THREE.BufferGeometry; sleeve?: THREE.BufferGeometry; leg?: THREE.BufferGeometry }): GarmentDetailTextures | null {
  if (spec.bra || spec.brief || spec.kind === "cap" || spec.kind === "shoes") return null;
  const s = style(spec, hex);
  const torsoDraw: Draw | null =
    spec.kind === "top" ? topDetails(spec, s, rig)
      : spec.kind === "jacket" ? jacketDetails(spec, s, rig)
        : spec.kind === "dress" ? dressDetails(spec, s, rig)
          : spec.kind === "skirt" ? skirtDetails(spec, s)
            : spec.kind === "pants" || spec.kind === "shorts" ? pantsDetails(spec, s) : null;
  return {
    torso: geo.torso && torsoDraw ? overlay(geo.torso, torsoDraw) : undefined,
    sleeve: geo.sleeve ? overlay(geo.sleeve, sleeveDetails(spec, s)) : undefined,
    leg: geo.leg ? overlay(geo.leg, legDetails(spec, s)) : undefined,
    cut: garmentCut(spec, rig, geo.torso) ?? undefined,
  };
}
