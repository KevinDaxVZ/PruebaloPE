"use client";

import { useState } from "react";
import { Check } from "lucide-react";

// Vista previa ilustrada del probador (portada): avatar con polo talla M y jean, con las medidas que
// compara el probador. Las tres vistas comparten el mismo lienzo de 240×450.
type View = "frente" | "perfil" | "espalda";

const SKIN = "#c68863";
const HAIR = "#2b1d16";
const SHIRT = "var(--fucsia)";
const SHIRT_SHADE = "var(--fucsia-dark)";
const PANTS = "#2f4a7a";
const SHOE = "#f4f4f6";
const SOLE = "#dfe1e7";
const INK = "#1d2235";
const LIP = "#8a4f3a";

/** Sombra o costura: tinta con transparencia, sirve sobre cualquier color de tela o piel. */
const shade = (opacity: number) => ({ fill: INK, opacity });
const seam = (opacity: number, width = 1.5) =>
  ({ stroke: INK, strokeOpacity: opacity, strokeWidth: width, fill: "none" });

/**
 * Zapatilla de perfil (punta hacia +x, suelo en y = 0). De frente y de espalda se dibuja en tres cuartos:
 * talones juntos y puntas hacia afuera, así se lee su silueta (de frente pura sería un bloque blanco).
 */
function Sneaker({ x, sx, sy = 0.8, back = false }: { x: number; sx: number; sy?: number; back?: boolean }) {
  const line = { vectorEffect: "non-scaling-stroke" as const, fill: "none" };
  return (
    <g transform={`translate(${x} 432) scale(${sx} ${sy})`}>
      <path d="M1 -6 L1 -24 Q1 -28 5 -28 L17 -28 Q21 -28 24 -24 Q31 -17 41 -14.5 Q52 -12 53.5 -6 Z"
        fill={SHOE} stroke={INK} strokeOpacity={0.35} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      <path d="M42 -14.2 Q52 -12 53.5 -6 L40 -6 Q39.5 -11 42 -14.2 Z" fill={SOLE} />
      <path d="M9 -10 Q22 -9 33 -18" stroke={SHIRT} strokeWidth={2.6} strokeLinecap="round" {...line} />
      {!back && <path d="M24 -22.5 L27 -25 M28 -19.5 L31 -22 M32.5 -17 L35 -19.5" stroke={INK} strokeOpacity={0.5} strokeWidth={1.3} strokeLinecap="round" {...line} />}
      <path d="M1 -25 Q-2 -24 -2 -20 L-2 -11 L1 -9 Z" fill={INK} opacity={0.75} />
      <path d="M-2.5 -7 L51 -7 Q55.5 -7 55.5 -3.5 Q55.5 0 51 0 L0.5 0 Q-2.5 0 -2.5 -3 Z"
        fill="#ffffff" stroke={INK} strokeOpacity={0.3} strokeWidth={1.1} vectorEffect="non-scaling-stroke" />
      <path d="M-2 -3.3 L55 -3.3" stroke={SOLE} strokeWidth={1.4} {...line} />
    </g>
  );
}

/** Par de zapatillas de frente o de espalda, bajo la basta del jean (piernas en x 92–116 y 124–148). */
function Shoes({ back = false }: { back?: boolean }) {
  return (
    <>
      <Sneaker x={115} sx={-0.74} sy={0.95} back={back} />
      <Sneaker x={125} sx={0.74} sy={0.95} back={back} />
    </>
  );
}

const JEAN = "M87 226 L153 226 L156 262 Q158 300 154 334 L148 410 L124 410 L122 336 Q121 300 120 270 Q119 300 118 336 L116 410 L92 410 L86 334 Q82 300 84 262 Z";
const ARM_L = "M66 146 Q60 180 62 206 Q63 228 68 246 L66 262 Q68 270 74 268 L78 256 Q80 246 78 238 Q76 214 78 200 Q80 176 84 150 Z";
const ARM_R = "M174 146 Q180 180 178 206 Q177 228 172 246 L174 262 Q172 270 166 268 L162 256 Q160 246 162 238 Q164 214 162 200 Q160 176 156 150 Z";
const TEE = "M108 88 Q120 94 132 88 L160 96 Q170 100 172 110 L180 146 L158 154 L156 136 L155 232 Q120 238 85 232 L84 136 L82 154 L60 146 L68 110 Q70 100 80 96 Z";

function Front({ measures }: { measures: boolean }) {
  return (
    <g>
      <Shoes />
      <path d={JEAN} fill={PANTS} />
      <path d="M118 282 L116 410 L109 410 L113 300 Z" {...shade(0.18)} />
      <path d="M156 262 Q158 300 154 334 L148 410 L141 410 L148 334 Q151 300 150 262 Z" {...shade(0.18)} />
      <path d="M87 226 L153 226 L153.8 237 L86.3 237 Z" {...shade(0.22)} />
      <path d="M120 237 L120 268" {...seam(0.35)} />
      <path d="M120 262 Q126 262 127 246" stroke="#e9c46a" strokeOpacity={0.7} strokeWidth={1} fill="none" strokeDasharray="2 2" />
      <path d="M90 240 Q102 241 106 254 M150 240 Q138 241 134 254" {...seam(0.35)} />
      <path d="M95 330 Q103 334 111 330 M129 330 Q137 334 145 330" {...seam(0.25, 1.4)} />
      <path d="M92.4 403 L116.2 403 M123.8 403 L147.6 403" {...seam(0.3, 1.4)} />
      <path d={ARM_L} fill={SKIN} />
      <path d={ARM_R} fill={SKIN} />
      <path d="M162 200 Q160 176 156 150 L163 150 Q165 178 166 204 Q165 226 168 246 L162 246 Q160 230 162 200 Z" {...shade(0.1)} />
      <path d="M110 66 L130 66 L131 90 Q120 96 109 90 Z" fill={SKIN} />
      <path d="M110 74 Q120 84 130 74 L130.5 82 Q120 90 109.5 82 Z" {...shade(0.14)} />
      <path d={TEE} fill={SHIRT} />
      <path d="M146 100 L160 96 Q170 100 172 110 L180 146 L172 149 L164 116 Q158 150 155 232 Q150 233.5 145 234 Q150 170 146 100 Z" {...shade(0.14)} />
      <path d="M108 88 Q120 100 132 88" stroke={SHIRT_SHADE} strokeWidth={4} strokeLinecap="round" fill="none" />
      <path d="M60.5 145 L82 153 M179.5 145 L158 153 M85.5 231 Q120 237 154.5 231" stroke={SHIRT_SHADE} strokeWidth={2.5} fill="none" />
      <path d="M86 142 Q92 148 92 160 M154 142 Q148 148 148 160" {...seam(0.18, 1.4)} />
      <path d="M96 206 Q104 212 109 222 M142 202 Q137 212 139 224" {...seam(0.16, 1.4)} />
      <ellipse cx="99" cy="52" rx="4" ry="7" fill={SKIN} />
      <ellipse cx="141" cy="52" rx="4" ry="7" fill={SKIN} />
      <ellipse cx="120" cy="48" rx="21" ry="26" fill={SKIN} />
      <path d="M99 50 Q95 22 118 17 Q139 15 143.5 36 Q145 44 141 51 Q139 37 129 33 Q118 39 105 36 Q101 41 99 50 Z" fill={HAIR} />
      <path d="M107 44 Q112 42 116 44 M124 44 Q128 42 133 44" stroke={HAIR} strokeWidth={1.8} strokeLinecap="round" fill="none" />
      <circle cx="112" cy="50" r="2" fill={HAIR} />
      <circle cx="128" cy="50" r="2" fill={HAIR} />
      <path d="M120 52 Q117.5 58 121 60" {...seam(0.3, 1.4)} strokeLinecap="round" />
      <path d="M114 65 Q120 68.5 126 65" stroke={LIP} strokeWidth={1.8} strokeLinecap="round" fill="none" />
      {measures && (
        // contorno de pecho y largo desde el punto alto del hombro: lo que compara el probador
        <g stroke={INK} fill="none">
          <path d="M84 126 L156 126" strokeWidth={1.4} strokeDasharray="4 3" />
          <path d="M156 126 L172 108" strokeWidth={1} />
          <path d="M48 89 L48 232 M43 89 L53 89 M43 232 L53 232" strokeWidth={1.4} />
          <path d="M48 89 L108 89" strokeWidth={1} strokeDasharray="2 3" />
        </g>
      )}
    </g>
  );
}

function Back() {
  return (
    <g>
      <Shoes back />
      <path d={JEAN} fill={PANTS} />
      <path d="M84 262 Q82 300 86 334 L92 410 L99 410 L92 334 Q89 300 90 262 Z" {...shade(0.18)} />
      <path d="M122 282 L124 410 L131 410 L127 300 Z" {...shade(0.18)} />
      <path d="M87 226 L153 226 L153.8 237 L86.3 237 Z" {...shade(0.22)} />
      <path d="M87 244 Q104 246 120 254 Q136 246 153 244 M120 254 L120 270" {...seam(0.35)} />
      <path d="M94 252 L113 254 L112 274 L103.5 279 L95 273 Z M146 252 L127 254 L128 274 L136.5 279 L145 273 Z" {...seam(0.35)} />
      <path d="M92.4 403 L116.2 403 M123.8 403 L147.6 403" {...seam(0.3, 1.4)} />
      <path d={ARM_L} fill={SKIN} />
      <path d={ARM_R} fill={SKIN} />
      <path d="M78 200 Q80 176 84 150 L77 150 Q75 178 74 204 Q75 226 72 246 L78 246 Q80 230 78 200 Z" {...shade(0.1)} />
      <path d="M110 66 L130 66 L131 90 Q120 94 109 90 Z" fill={SKIN} />
      <path d={TEE} fill={SHIRT} />
      <path d="M94 100 L80 96 Q70 100 68 110 L60 146 L68 149 L76 116 Q82 150 85 232 Q90 233.5 95 234 Q90 170 94 100 Z" {...shade(0.14)} />
      <path d="M108 88 Q120 93 132 88" stroke={SHIRT_SHADE} strokeWidth={4} strokeLinecap="round" fill="none" />
      <path d="M60.5 145 L82 153 M179.5 145 L158 153 M85.5 231 Q120 237 154.5 231" stroke={SHIRT_SHADE} strokeWidth={2.5} fill="none" />
      <path d="M104 150 Q120 158 136 150 M100 196 Q112 204 118 216" {...seam(0.14, 1.4)} />
      <ellipse cx="99" cy="52" rx="4" ry="7" fill={SKIN} />
      <ellipse cx="141" cy="52" rx="4" ry="7" fill={SKIN} />
      <path d="M99 48 Q98 19 120 17 Q142 19 141 48 Q141 69 129 74 L111 74 Q99 69 99 48 Z" fill={HAIR} />
      <path d="M111 66 Q120 70 129 66" stroke="#000" strokeOpacity={0.25} strokeWidth={1.4} fill="none" />
    </g>
  );
}

function Side() {
  return (
    <g>
      <Sneaker x={101} sx={1} sy={0.95} />
      <path d="M100 226 L140 226 Q146 250 144 270 Q140 300 134 334 L130 410 L106 410 L108 334 Q104 300 100 270 Q98 250 100 226 Z" fill={PANTS} />
      <path d="M100 226 L108 226 Q106 250 108 270 Q112 300 114 334 L112 410 L106 410 L108 334 Q104 300 100 270 Q98 250 100 226 Z" {...shade(0.16)} />
      <path d="M100 226 L140 226 L141.5 236 L99.3 236 Z" {...shade(0.22)} />
      <path d="M101 244 L110 244 L110 262 L102 264" {...seam(0.35)} />
      <path d="M123 236 Q121 320 119 410" {...seam(0.25, 1.4)} />
      <path d="M106.5 403 L130.5 403" {...seam(0.3, 1.4)} />
      <path d="M112 66 L128 66 L130 92 Q120 96 110 92 Z" fill={SKIN} />
      <path d="M104 90 Q118 85 132 91 Q143 98 145 120 Q147 170 143 232 Q122 237 100 232 Q97 170 99 120 Q98 98 104 90 Z" fill={SHIRT} />
      <path d="M100 232 Q97 170 99 120 Q98 98 104 90 L110 89 Q104 110 106 150 Q104 200 108 233.5 Z" {...shade(0.12)} />
      <path d="M100.5 231 Q122 236.5 142.5 231" stroke={SHIRT_SHADE} strokeWidth={2.5} fill="none" />
      <path d="M114 150 L134 148 Q136 190 132 206 Q134 230 136 248 L138 262 Q136 270 130 268 L126 258 Q122 240 120 228 Q118 206 116 196 Q112 176 114 150 Z" fill={SKIN} />
      <path d="M107 98 Q126 94 134 106 L137 150 L112 155 Q105 130 107 98 Z" fill={SHIRT} stroke={SHIRT_SHADE} strokeWidth={1.6} strokeOpacity={0.8} />
      <path d="M112 154 L137 149.5" stroke={SHIRT_SHADE} strokeWidth={2.5} fill="none" />
      <path d="M114 92 Q122 88 130 92" stroke={SHIRT_SHADE} strokeWidth={3.5} strokeLinecap="round" fill="none" />
      <path d="M100 46 Q100 22 120 20 Q140 20 142 42 L146.5 52 Q146.5 55 142 56 L142 62 Q140 72 128 74 L118 74 Q104 70 100 56 Z" fill={SKIN} />
      <ellipse cx="114" cy="51" rx="4" ry="7" {...shade(0.12)} />
      <path d="M98 52 Q95 20 120 17 Q138 17 142.5 34 Q134 30 126 32 Q122 40 116 40 L112 59 Q103 63 98 52 Z" fill={HAIR} />
      <path d="M130 43 Q134 41 138.5 43.5" stroke={HAIR} strokeWidth={1.8} strokeLinecap="round" fill="none" />
      <circle cx="134.5" cy="48.5" r="1.9" fill={HAIR} />
      <path d="M136 64.5 Q139 65.5 141.5 63.5" stroke={LIP} strokeWidth={1.6} strokeLinecap="round" fill="none" />
    </g>
  );
}

const VIEWS: { id: View; label: string }[] = [
  { id: "frente", label: "Frente" },
  { id: "perfil", label: "Perfil" },
  { id: "espalda", label: "Espalda" },
];

function MeasureChip({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <p className={`absolute z-10 flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1.5 text-xs font-semibold shadow-md ring-1 ring-line ${className}`}>
      <Check size={14} strokeWidth={2.6} className="text-emerald-700" aria-hidden /> {children}
    </p>
  );
}

export function AvatarPreview() {
  const [view, setView] = useState<View>("frente");
  const front = view === "frente";

  return (
    <figure className="relative flex flex-col items-center">
      {/* Tarjeta de 424×560: figura y etiquetas se ubican en % para escalar con el ancho */}
      <div className="relative aspect-[424/560] w-full max-w-sm overflow-hidden rounded-[2rem] bg-surface ring-1 ring-line">
        {/* tarjeta de talla: el diferencial del probador */}
        <div className="absolute left-[4.7%] top-[3.6%] z-10 rounded-xl bg-ink px-3 py-2 text-white shadow-lg">
          <p className="text-[11px] text-[#c9ccd6]">Polo pima · talla M</p>
          <p className="font-display text-base font-extrabold">Te queda justo</p>
        </div>
        {front && (
          <>
            <MeasureChip className="left-[62.7%] top-[26.8%]">Pecho +10 cm</MeasureChip>
            <MeasureChip className="left-[3.3%] top-[36.8%]">Largo 70 cm</MeasureChip>
          </>
        )}
        <svg
          key={view}
          viewBox="0 0 240 450"
          role="img"
          aria-label={`Avatar con polo fucsia talla M y jean, vista de ${view}`}
          className="absolute left-[21.7%] top-[10.4%] h-[80.4%] w-[56.6%] animate-[turn_380ms_ease-out]"
        >
          <ellipse cx={view === "perfil" ? 124 : 120} cy="433" rx={view === "perfil" ? 52 : 72} ry="9" fill={INK} opacity={0.08} />
          {view === "perfil" ? <Side /> : view === "espalda" ? <Back /> : <Front measures />}
        </svg>
      </div>
      <div role="group" aria-label="Girar avatar" className="mt-4 inline-flex rounded-full bg-surface p-1 ring-1 ring-line">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={view === v.id}
            onClick={() => setView(v.id)}
            className={`min-h-11 rounded-full px-5 py-2 text-sm font-semibold transition-colors ${
              view === v.id ? "bg-ink text-white" : "text-muted hover:text-ink"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>
      <style>{`@keyframes turn{from{opacity:.2;transform:scaleX(.6)}to{opacity:1;transform:scaleX(1)}}@media (prefers-reduced-motion:reduce){svg{animation:none!important}}`}</style>
    </figure>
  );
}
