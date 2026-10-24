"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { post } from "@/lib/api";
import { SITE } from "@/lib/site";

type Message = { role: "user" | "assistant"; content: string };
type Reply = { reply: string; handoff: boolean; whatsapp: string };

const SUGGESTIONS = ["¿Cuánto cuesta el envío?", "¿Cómo elijo mi talla?", "¿Cómo puedo pagar?", "Cambios y devoluciones"];

const waLink = (number: string, question?: string) =>
  `https://wa.me/${number}?text=${encodeURIComponent(
    `Hola, vengo de la web de ${SITE.name}.${question ? ` Mi consulta: ${question}` : ""}`,
  )}`;

/** Burbuja de ayuda: responde dudas con IA y, si hace falta, pasa a WhatsApp. No guarda la conversación. */
export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [handoff, setHandoff] = useState(false);
  const [whatsapp, setWhatsapp] = useState(SITE.whatsapp);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" }); // sin return: en Chrome nuevo devuelve una promesa
  }, [messages, pending]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || pending) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setPending(true);
    try {
      const r = await post<Reply>("/chat", { messages: next.slice(-10) });
      setMessages([...next, { role: "assistant", content: r.reply }]);
      setWhatsapp(r.whatsapp);
      if (r.handoff) setHandoff(true);
    } catch {
      setMessages([...next, { role: "assistant", content: "No pude responder ahora. Escríbenos por WhatsApp y te ayudamos." }]);
      setHandoff(true);
    } finally {
      setPending(false);
    }
  }

  const lastQuestion = messages.findLast((m) => m.role === "user")?.content;

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir la ayuda"
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-ink py-3 pl-4 pr-5 font-semibold text-white shadow-lg hover:bg-ink/90">
          <MessageCircle size={22} /> <span className="hidden sm:inline">¿Te ayudo?</span>
        </button>
      )}
      {open && (
        <section role="dialog" aria-label={`Ayuda de ${SITE.name}`}
          className="fixed inset-x-4 bottom-4 z-40 flex max-h-[min(36rem,calc(100dvh-2rem))] flex-col overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-line sm:left-auto sm:w-96">
          <header className="flex items-center justify-between bg-ink px-4 py-3 text-white">
            <div>
              <h2 className="font-bold">Ayuda de {SITE.name}</h2>
              <p className="text-xs opacity-75">Asistente automático · responde al instante</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar la ayuda" className="rounded-full p-1.5 hover:bg-white/10">
              <X size={20} />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            <p className="max-w-[85%] rounded-2xl rounded-tl-sm bg-paper px-3.5 py-2.5 text-[15px]">
              ¡Hola! Te ayudo con tallas, el probador, envíos, pagos y cambios. ¿Qué necesitas?
            </p>
            {!messages.length && (
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)}
                    className="rounded-full px-3 py-1.5 text-sm ring-1 ring-line hover:ring-ink">{s}</button>
                ))}
              </div>
            )}
            {messages.map((m, i) => (
              <p key={i} className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[15px] ${
                m.role === "user" ? "ml-auto rounded-tr-sm bg-fucsia text-white" : "rounded-tl-sm bg-paper"}`}>
                {m.content}
              </p>
            ))}
            {pending && <p className="w-fit rounded-2xl rounded-tl-sm bg-paper px-3.5 py-2.5 text-muted">Escribiendo…</p>}
            {handoff && (
              <a href={waLink(whatsapp, lastQuestion)} target="_blank" rel="noopener noreferrer"
                className="block rounded-xl bg-[#1f8a4c] px-4 py-3 text-center font-bold text-white hover:bg-[#18723e]">
                Hablar con una persona por WhatsApp
              </a>
            )}
            <div ref={endRef} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="border-t border-line p-3">
            <div className="flex gap-2">
              <label htmlFor="chat-input" className="sr-only">Escribe tu pregunta</label>
              <input id="chat-input" ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000}
                placeholder="Escribe tu pregunta…" autoComplete="off"
                className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2.5 text-[15px] outline-none focus:border-ink" />
              <button type="submit" disabled={pending || !input.trim()} aria-label="Enviar"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-fucsia text-white disabled:opacity-50">
                <Send size={18} />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-muted">
              No escribas datos personales ni de tarjeta. ¿Prefieres una persona?{" "}
              <a href={waLink(whatsapp, lastQuestion)} target="_blank" rel="noopener noreferrer" className="font-semibold underline">WhatsApp</a>
            </p>
          </form>
        </section>
      )}
    </>
  );
}
