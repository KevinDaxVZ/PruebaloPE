"use client";

import { CameraControls, ContactShadows, Environment, Html, Lightformer } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { Body } from "@/lib/avatar/body";
import { buildOutfit, buildRig, shoeGeometry, type GarmentSpec, type Rig } from "@/lib/avatar/geometry";
import { bodyGeometry, HAIR_PROXY, loadHuman, proxyGeometry, shapeHuman, type HumanAssets } from "@/lib/avatar/human";
import { proxyTexture, skinTexture } from "@/lib/avatar/skin";
import { garmentDetails } from "@/lib/avatar/details";
import { garmentTexture } from "@/lib/avatar/textures";
import { seatFor, seatGeometry, seatPositions } from "@/lib/avatar/seated";
import { Wheelchair } from "./wheelchair";

export type View = "frente" | "perfil" | "espalda";
export type SceneGarment = { spec: GarmentSpec; image: string | null; hex: string };

const AZIMUTH: Record<View, number> = { frente: 0, perfil: Math.PI / 2, espalda: Math.PI };

// Medida real (cm) del lado mayor de la prenda en su foto, para la escala del tejido
const PHOTO_SIZE: Record<GarmentSpec["kind"], number> = {
  top: 68, jacket: 70, dress: 100, pants: 100, shorts: 45, skirt: 60, shoes: 27, cap: 25,
};
const photoSize = (s: GarmentSpec) => s.m.largo ?? s.m.largo_pie ?? PHOTO_SIZE[s.kind] ?? 70;
// Estampadas: se repite el dibujo de la foto. Las lisas (la mayoría) llevan su color y el grano de la tela
const PATTERNED = /multicolor|estampad|cuadros|rayas|rayad|floral|flores|animal print|camuflaje|leopardo/i;

function useGarmentTexture(g: SceneGarment) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  const size = photoSize(g.spec);
  const patterned = PATTERNED.test(g.spec.name);
  // Satén: color liso con brillo; muestrear la foto copia los pliegues como si fueran estampado
  const plain = g.spec.style?.fabric === "satin";
  useEffect(() => {
    let alive = true;
    if (g.image && !plain) garmentTexture(g.image, g.hex, size, patterned).then((t) => alive && setTex(t));
    return () => { alive = false; };
  }, [g.image, g.hex, size, patterned, plain]);
  return plain ? null : tex;
}

function GarmentMaterial({ g, cut }: { g: SceneGarment; cut?: THREE.Texture }) {
  const tex = useGarmentTexture(g);
  return (
    <meshStandardMaterial
      key={`${tex ? "tex" : "color"}-${cut ? cut.uuid : ""}`}
      map={tex}
      alphaMap={cut ?? null}
      alphaTest={cut ? 0.5 : 0}
      color={tex ? "#ffffff" : g.hex}
      roughness={g.spec.style?.fabric === "satin" ? 0.36 : 0.86}
      side={THREE.DoubleSide}
      polygonOffset
      polygonOffsetFactor={-1}
    />
  );
}

/** Capa transparente de detalles (costuras, botones, bolsillos…) sobre la misma malla de la prenda. */
function DetailMaterial({ map, cut }: { map: THREE.Texture; cut?: THREE.Texture }) {
  return (
    <meshStandardMaterial key={cut?.uuid ?? "full"} map={map} alphaMap={cut ?? null} transparent depthWrite={false} roughness={0.8}
      side={THREE.DoubleSide}
      polygonOffset polygonOffsetFactor={-2} />
  );
}

/** Color lineal × 2: las texturas de detalle están normalizadas a 0.5. */
const doubled = (hex: string) => new THREE.Color(hex).multiplyScalar(2);

function useDisposable<T extends { dispose(): void } | null | undefined>(value: T) {
  useEffect(() => () => value?.dispose(), [value]);
  return value;
}

/** Cúpula de la gorra (radio 1), con UV en metros de tela como el resto de prendas (~60 cm de contorno). */
const CAP_DOME = (() => {
  const g = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.15);
  return g;
})();

/** Gorra: cúpula desde la frente que cubre la cabeza y el cabello, con visera al frente. */
function Cap({ rig, g, hair, head }: { rig: Rig; g: SceneGarment; hair: THREE.BufferGeometry | null; head: number }) {
  const { center, radii } = rig.head;
  // Cabeza más chica que la talla: la gorra queda suelta (más grande)
  const loose = Math.min(Math.max((g.spec.m.contorno_cabeza_min ?? head) / head, 1), 1.1);
  const base = rig.y.eyes + 0.026;
  let top = center[1] + radii[1], rx = radii[0], z0 = center[2] - radii[2], z1 = center[2] + radii[2];
  if (hair) {
    const p = hair.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < base) continue;
      top = Math.max(top, p.getY(i));
      rx = Math.max(rx, Math.abs(p.getX(i)));
      z0 = Math.min(z0, p.getZ(i));
      z1 = Math.max(z1, p.getZ(i));
    }
  }
  const rz = (z1 - z0) / 2 + 0.006, cz = (z0 + z1) / 2;
  return (
    <group position={[0, base, cz]}>
      <mesh geometry={CAP_DOME} scale={[(rx + 0.006) * loose, (top - base + 0.008) * loose, rz * loose]}>
        <GarmentMaterial g={g} />
      </mesh>
      <mesh position={[0, 0.002, rz * 0.82]} rotation={[0.16, 0, 0]} scale={[1, 1, 1.5]}>
        <cylinderGeometry args={[rx * 0.92, rx * 0.92, 0.005, 48, 1, false, -Math.PI / 2, Math.PI]} />
        <GarmentMaterial g={g} />
      </mesh>
    </group>
  );
}

function Mannequin({ A, body, face, garments }: { A: HumanAssets; body: Body; face: string | null; garments: SceneGarment[] }) {
  const shape = useMemo(() => shapeHuman(A, body), [A, body]);
  // En silla de ruedas: el cuerpo se sienta; la ropa se arma de pie (rig) y después se dobla igual que el cuerpo
  const seat = useMemo(() => (body.seated ? seatFor(A, shape) : null), [A, shape, body.seated]);
  const posed = useMemo(() => (seat ? { ...shape, pos: seatPositions(seat, shape.pos.slice()) } : shape), [shape, seat]);
  const { geometry, normals } = useMemo(() => bodyGeometry(A, posed), [A, posed]);
  useDisposable(geometry);
  const rig = useMemo(() => buildRig(A, shape), [A, shape]);
  const outfit = useMemo(() => buildOutfit(rig, body, garments.map((g) => g.spec)), [rig, body, garments]);
  useEffect(() => () => outfit.forEach((o) => { o.torso?.dispose(); o.leg?.dispose(); o.sleeve?.dispose(); }), [outfit]);
  // los detalles se dibujan sobre la prenda de pie (miden sus filas por altura); la textura sigue a la malla doblada
  const details = useMemo(() => outfit.map((o) => {
    const g = garments.find((x) => x.spec === o.spec);
    return g ? garmentDetails(o.spec, g.hex, rig, o) : null;
  }), [outfit, garments, rig]);
  useEffect(() => () => details.forEach((d) => d && Object.values(d).forEach((t) => t?.dispose())), [details]);
  const worn = useMemo(() => {
    if (!seat) return outfit;
    const { position, quaternion } = rig.armFrame;
    const arm = new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion(...quaternion), new THREE.Vector3(1, 1, 1));
    return outfit.map((o) => ({
      ...o,
      torso: o.torso && seatGeometry(seat, o.torso, undefined, o.spec.kind === "pants" || o.spec.kind === "shorts"),
      leg: o.leg && seatGeometry(seat, o.leg),
      sleeve: o.sleeve && seatGeometry(seat, o.sleeve, arm),
    }));
  }, [outfit, seat, rig]);
  useEffect(() => () => {
    if (worn !== outfit) worn.forEach((o) => { o.torso?.dispose(); o.leg?.dispose(); o.sleeve?.dispose(); });
  }, [worn, outfit]);

  const hairName = HAIR_PROXY[body.hair_style];
  const parts = useMemo(() => ({
    eyes: proxyGeometry(A, posed, "eyes"),
    brows: proxyGeometry(A, posed, "eyebrows"),
    lashes: proxyGeometry(A, posed, "eyelashes"),
    hair: hairName ? proxyGeometry(A, posed, hairName) : null,
  }), [A, posed, hairName]);
  useEffect(() => () => Object.values(parts).forEach((g) => g?.dispose()), [parts]);

  const [skinTex, setSkinTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let alive = true;
    skinTexture(A, shape, normals, body.sex, body.skin, face).then((t) => {
      if (alive) setSkinTex((old) => { old?.dispose(); return t; });
      else t.dispose();
    });
    return () => { alive = false; };
  }, [A, shape, normals, body.sex, body.skin, face]);

  const byKind = (k: string) => garments.find((g) => g.spec.kind === k);
  const shoes = byKind("shoes"), cap = byKind("cap");
  // Largo de la zapatilla según su talla (interior un poco más largo que el pie)
  const shoeLength = shoes?.spec.m.largo_pie ? Math.min(Math.max((shoes.spec.m.largo_pie + 1) / (body.foot + 1), 1), 1.15) : 1;
  const shoe = useMemo(() => {
    if (!shoes) return null;
    const g = shoeGeometry(A, shape, normals, shoeLength);
    if (!seat) return g;
    const out = { upper: seatGeometry(seat, g.upper), accents: seatGeometry(seat, g.accents), laces: seatGeometry(seat, g.laces), sole: seatGeometry(seat, g.sole) };
    Object.values(g).forEach((x) => x.dispose());
    return out;
  }, [A, shape, normals, shoes, shoeLength, seat]);
  useEffect(() => () => { if (shoe) Object.values(shoe).forEach((g) => g.dispose()); }, [shoe]);

  const { position: armPos, quaternion: armQuat } = rig.armFrame;
  const hairColor = doubled(body.hair_color);

  return (
    <group position={[0, -(seat?.drop ?? 0), 0]}>
      <mesh geometry={geometry}>
        <meshPhysicalMaterial
          key={skinTex ? "t" : "c"}
          map={skinTex}
          color={skinTex ? doubled(body.skin) : body.skin}
          roughness={0.58}
          sheen={0.35}
          sheenRoughness={0.7}
          sheenColor={body.skin}
        />
      </mesh>
      <mesh geometry={parts.eyes}>
        <meshPhysicalMaterial map={proxyTexture("eyes.webp", true)} alphaTest={0.5} roughness={0.12} clearcoat={1} />
      </mesh>
      <mesh geometry={parts.brows}>
        <meshStandardMaterial map={proxyTexture("eyebrows.webp", false)} color={hairColor} alphaTest={0.3} transparent
          depthWrite={false} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <mesh geometry={parts.lashes}>
        <meshStandardMaterial map={proxyTexture("eyelashes.webp", false)} color="#2a211c" alphaTest={0.3} transparent
          depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {parts.hair && hairName && (
        <mesh geometry={parts.hair}>
          <meshStandardMaterial map={proxyTexture(`${hairName}.webp`, false)} color={hairColor} alphaTest={0.45}
            alphaToCoverage roughness={0.55} side={THREE.DoubleSide} />
        </mesh>
      )}
      {shoe && shoes && [1, -1].map((side) => (
        <group key={side} scale={[side, 1, 1]}>
          <mesh geometry={shoe.upper}>
            {/* zapatillas lisas: el color de la variante (la foto mezcla capellada, suela y cordones) */}
            {PATTERNED.test(shoes.spec.name)
              ? <GarmentMaterial g={shoes} />
              : <meshStandardMaterial color={shoes.hex} roughness={0.7} side={THREE.DoubleSide} />}
          </mesh>
          <mesh geometry={shoe.accents}>
            <meshStandardMaterial color={new THREE.Color(shoes.hex).multiplyScalar(0.55)} roughness={0.6} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={shoe.laces}><meshStandardMaterial color="#f2f0ea" roughness={0.85} side={THREE.DoubleSide} /></mesh>
          <mesh geometry={shoe.sole}><meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} /></mesh>
        </group>
      ))}

      {worn.map((o, k) => {
        const g = garments.find((x) => x.spec === o.spec)!;
        const d = details[k];
        return (
          <group key={`${o.spec.kind}-${o.spec.name}`}>
            {o.torso && <mesh geometry={o.torso}><GarmentMaterial g={g} cut={d?.cut} /></mesh>}
            {o.torso && d?.torso && <mesh geometry={o.torso}><DetailMaterial map={d.torso} cut={d.cut} /></mesh>}
            {[1, -1].map((side) => (
              <group key={side} scale={[side, 1, 1]}>
                {o.leg && <mesh geometry={o.leg}><GarmentMaterial g={g} /></mesh>}
                {o.leg && d?.leg && <mesh geometry={o.leg}><DetailMaterial map={d.leg} /></mesh>}
                {o.sleeve && (
                  <group position={armPos} quaternion={armQuat}>
                    <mesh geometry={o.sleeve}><GarmentMaterial g={g} /></mesh>
                    {d?.sleeve && <mesh geometry={o.sleeve}><DetailMaterial map={d.sleeve} /></mesh>}
                  </group>
                )}
              </group>
            ))}
          </group>
        );
      })}
      {cap && <Cap rig={rig} g={cap} hair={parts.hair} head={body.head} />}
      {seat && <group position={[0, seat.drop, 0]}><Wheelchair seat={seat} /></group>}
    </group>
  );
}

/** Encuadre: apunta al centro del cuerpo y gira la cámara al cambiar de vista. */
function Framing({ height, view }: { height: number; view: View }) {
  const controls = useThree((s) => s.controls) as CameraControls | null;
  useEffect(() => {
    controls?.setLookAt(0, height * 0.52, height * 2.3, 0, height * 0.5, 0, false);
  }, [controls, height]);
  useEffect(() => {
    controls?.rotateAzimuthTo(AZIMUTH[view], true);
  }, [controls, view]);
  return null;
}

// Ropa interior base (lo único que lleva el avatar si no se prueba nada): sostén y trusa en ella, trusa en él
const UNDERWEAR = "#34384a";
function baseTop(b: Body): SceneGarment | null {
  if (b.sex === "male") return null;
  const m = { pecho: b.chest + 0.5, cintura: b.waist + 0.5, cadera: b.hip + 0.5 };
  return { spec: { kind: "top", sleeve: "none", m, name: "base-sosten", bra: true }, image: null, hex: UNDERWEAR };
}
const baseBottom = (b: Body): SceneGarment => ({
  spec: { kind: "shorts", sleeve: "none", m: { cintura: b.waist + 1, cadera: b.hip + 1 }, name: "base-trusa", brief: true },
  image: null, hex: UNDERWEAR,
});

function Loading() {
  return (
    <Html center>
      <p className="whitespace-nowrap rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-ink shadow">Cargando tu avatar…</p>
    </Html>
  );
}

export default function AvatarScene({ body, face, garments, view }: {
  body: Body; face: string | null; garments: SceneGarment[]; view: View;
}) {
  // sentado, la cabeza queda más o menos a 3/4 de la estatura (+ el apoyapiés): encuadre más bajo
  const H = body.seated ? (body.height / 100) * 0.76 + 0.08 : body.height / 100;
  const [A, setA] = useState<HumanAssets | null>(null);
  useEffect(() => { loadHuman().then(setA); }, []);
  const dressed = useMemo(() => {
    const kinds = new Set(garments.map((g) => g.spec.kind));
    const out = [...garments];
    const top = baseTop(body);
    if (top && !kinds.has("dress") && !kinds.has("top")) out.push(top);
    if (!kinds.has("dress") && !kinds.has("pants") && !kinds.has("shorts") && !kinds.has("skirt")) out.push(baseBottom(body));
    return out;
  }, [garments, body]);

  return (
    <Canvas camera={{ position: [0, H * 0.52, H * 2.3], fov: 34 }} dpr={[1, 2]} gl={{ antialias: true }}>
      <ambientLight intensity={0.25} />
      <directionalLight position={[2, 4, 3]} intensity={1.4} />
      <directionalLight position={[-3, 2.5, -2]} intensity={0.5} />
      {/* Estudio fotográfico generado localmente (sin descargar mapas de entorno) */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={2.2} position={[0, 3, 4]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-4, 2, 0]} rotation-y={Math.PI / 2} scale={[4, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[4, 2, 0]} rotation-y={-Math.PI / 2} scale={[4, 4, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[0, 2, -4]} rotation-y={Math.PI} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.4} position={[0, -2, 0]} rotation-x={-Math.PI / 2} scale={[8, 8, 1]} color="#e9e2d9" />
      </Environment>
      {A ? <Mannequin A={A} body={body} face={face} garments={dressed} /> : <Loading />}
      <ContactShadows position={[0, 0.001, 0]} opacity={0.4} scale={2.4} blur={2.2} far={1.2} />
      <CameraControls makeDefault minDistance={0.6} maxDistance={4.5} minPolarAngle={0.5} maxPolarAngle={Math.PI / 2 + 0.05}
        truckSpeed={0} dollySpeed={0.6} />
      <Framing height={H} view={view} />
    </Canvas>
  );
}
