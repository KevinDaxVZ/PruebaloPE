"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { Seat } from "@/lib/avatar/seated";

// Silla de ruedas manual, armada a la medida del cuerpo sentado (ver seatFor): ruedas de 24", aros para impulsarse,
// ruedas delanteras pequeñas, asiento y respaldo de tela y apoyapiés.
const R = 0.3; // radio de la rueda trasera (m)
const FRAME = { color: "#3a4150", metalness: 0.65, roughness: 0.32 };
const FABRIC = { color: "#23262f", roughness: 0.9 };

/** Tubo entre dos puntos. */
function Tube({ a, b, r = 0.011, mat = FRAME }: { a: [number, number, number]; b: [number, number, number]; r?: number; mat?: object }) {
  const { position, quaternion, length } = useMemo(() => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    return {
      position: A.clone().add(B).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()),
      length: d.length(),
    };
  }, [a, b]);
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[r, r, length, 16]} />
      <meshStandardMaterial {...mat} />
    </mesh>
  );
}

/** Rueda trasera con llanta, rayos y aro de empuje (el aro va hacia afuera: side = +1 izquierda, −1 derecha). */
function RearWheel({ x, z, side }: { x: number; z: number; side: number }) {
  const spokes = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), []);
  return (
    // leve caída (camber): la parte de arriba de la rueda más cerca del asiento
    <group position={[x, R, z]} rotation={[0, 0, side * 0.05]}>
      <group rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <torusGeometry args={[R - 0.016, 0.017, 16, 72]} />
          <meshStandardMaterial color="#17181c" roughness={0.85} />
        </mesh>
        <mesh>
          <torusGeometry args={[R - 0.036, 0.008, 10, 72]} />
          <meshStandardMaterial color="#b9bec8" metalness={0.8} roughness={0.25} />
        </mesh>
        {spokes.map((a) => (
          <mesh key={a} rotation={[0, 0, a]} position={[Math.cos(a + Math.PI / 2) * (R - 0.04) / 2, Math.sin(a + Math.PI / 2) * (R - 0.04) / 2, 0]}>
            <cylinderGeometry args={[0.0016, 0.0016, R - 0.04, 6]} />
            <meshStandardMaterial color="#c9cdd5" metalness={0.8} roughness={0.3} />
          </mesh>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.05, 20]} />
          <meshStandardMaterial color="#b9bec8" metalness={0.8} roughness={0.25} />
        </mesh>
        {/* aro de empuje, un poco hacia afuera */}
        <mesh position={[0, 0, side * 0.03]}>
          <torusGeometry args={[R - 0.05, 0.009, 12, 72]} />
          <meshStandardMaterial color="#d6246e" metalness={0.5} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

/** Rueda delantera pequeña con su horquilla. */
function Caster({ x, z, frameY }: { x: number; z: number; frameY: number }) {
  const r = 0.065;
  return (
    <group>
      <group position={[x, r, z]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <torusGeometry args={[r - 0.012, 0.014, 12, 40]} />
          <meshStandardMaterial color="#17181c" roughness={0.85} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r - 0.02, r - 0.02, 0.022, 24]} />
          <meshStandardMaterial color="#8a909c" metalness={0.6} roughness={0.35} />
        </mesh>
      </group>
      <Tube a={[x, r, z]} b={[x, r + 0.09, z - 0.02]} r={0.008} />
      <Tube a={[x, r + 0.09, z - 0.02]} b={[x, frameY, z - 0.02]} r={0.012} />
    </group>
  );
}

export function Wheelchair({ seat }: { seat: Seat }) {
  const { top, back, front, half, foot } = seat;
  const rail = top - 0.05; // tubo lateral bajo el cojín
  const wx = half + 0.05; // centro de la rueda trasera
  const wz = back + 0.07;
  const backTop = top + 0.42;
  return (
    <group>
      {[1, -1].map((side) => {
        const x = side * (half + 0.005);
        return (
          <group key={side}>
            <RearWheel x={side * wx} z={wz} side={side} />
            <Caster x={side * (half - 0.03)} z={front - 0.01} frameY={rail} />
            {/* lateral, respaldo con manija, eje y bajada al apoyapiés */}
            <Tube a={[x, rail, back]} b={[x, rail, front]} />
            <Tube a={[x, rail - 0.02, back]} b={[x, backTop, back - 0.03]} />
            <Tube a={[x, backTop, back - 0.03]} b={[x, backTop + 0.01, back - 0.13]} r={0.014} mat={{ color: "#17181c", roughness: 0.8 }} />
            <Tube a={[x, R, wz]} b={[x, rail, wz]} />
            <Tube a={[side * wx, R, wz]} b={[x, R, wz]} r={0.009} />
            <Tube a={[x, rail, front]} b={[x * 0.85, foot.y + 0.02, foot.z0 + 0.02]} />
          </group>
        );
      })}
      {/* cojín y respaldo de tela */}
      <mesh position={[0, top - 0.025, (back + front) / 2]}>
        <boxGeometry args={[half * 2, 0.05, front - back]} />
        <meshStandardMaterial {...FABRIC} />
      </mesh>
      <mesh position={[0, top + 0.205, back - 0.018]} rotation={[-0.06, 0, 0]}>
        <boxGeometry args={[half * 2, 0.39, 0.025]} />
        <meshStandardMaterial {...FABRIC} />
      </mesh>
      {/* apoyapiés */}
      <mesh position={[0, foot.y - 0.01, (foot.z0 + foot.z1) / 2]}>
        <boxGeometry args={[half * 1.7, 0.016, Math.max(foot.z1 - foot.z0, 0.18)]} />
        <meshStandardMaterial color="#2b2f38" metalness={0.4} roughness={0.5} />
      </mesh>
    </group>
  );
}
