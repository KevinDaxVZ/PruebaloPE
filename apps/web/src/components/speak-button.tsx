"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Square, Volume2 } from "lucide-react";

const subscribeNoop = () => () => {};

/** Precio para leer en voz alta: "69 soles con 90" (la voz lee mal "S/ 69.90"). */
export function spokenPrice(price: string | number) {
  const [soles, cents] = Number(price).toFixed(2).split(".");
  return cents === "00" ? `${soles} soles` : `${soles} soles con ${Number(cents)}`;
}

/** Lee un texto con la voz del navegador (gratis, sin servidor). Si el navegador no tiene voces, no se muestra. */
export function SpeakButton({ text, label = "Escuchar" }: { text: string; label?: string }) {
  const supported = useSyncExternalStore(subscribeNoop, () => "speechSynthesis" in window, () => false);
  const [speaking, setSpeaking] = useState(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  // al salir de la página no sigue hablando
  useEffect(() => () => { if (current.current) window.speechSynthesis.cancel(); }, []);

  if (!supported) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (speaking) {
      current.current = null;
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    u.voice = voices.find((v) => v.lang === "es-PE") ?? voices.find((v) => v.lang === "es-419" || v.lang === "es-US")
      ?? voices.find((v) => v.lang.startsWith("es")) ?? null;
    u.lang = u.voice?.lang ?? "es-PE";
    u.rate = 0.95;
    u.onend = u.onerror = () => {
      if (current.current === u) current.current = null;
      setSpeaking(false);
    };
    current.current = u;
    synth.speak(u);
    setSpeaking(true);
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={speaking}
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-line hover:ring-ink">
      {speaking ? <Square size={14} aria-hidden /> : <Volume2 size={16} aria-hidden />} {speaking ? "Detener" : label}
    </button>
  );
}
