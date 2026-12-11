"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Accessibility, Camera, Check, Loader2, Maximize2, Minimize2, Pencil, Plus, Share2, Shirt, ShoppingBag, Trash2, Upload, User, X } from "lucide-react";
import { useSession } from "@/components/auth/session-provider";
import { Notice } from "@/components/auth/form-ui";
import type { SceneGarment, View } from "@/components/avatar/avatar-scene";
import { StockAlert } from "@/components/catalog/stock-alert";
import { Hanger } from "@/components/icons/hanger";
import { track } from "@/lib/analytics";
import { api, ApiError } from "@/lib/api";
import { addToCart, getCart, removeFromCart, useCart, type CartItem } from "@/lib/cart";
import { addToCloset, removeFromCloset, useCloset, type ClosetItem } from "@/lib/closet";
import { SITE } from "@/lib/site";
import {
  DEFAULT_HEIGHT, defaultBody, estimateBody, HAIR_COLORS, MEASURE_LIMITS, SKIN_TONES, withHeight,
  type FitPref, type Body, type Build, type HairStyle, type Sex,
} from "@/lib/avatar/body";
import { describeFit, evaluateFit, garmentKind, prefNote, recommendSize, sleeveFor, SLOT, type Fit, type GarmentKind } from "@/lib/avatar/fit";
import { SpeakButton } from "@/components/speak-button";
import { seatedTips } from "@/lib/adaptive";
import {
  activeProfileId, deleteProfile, draftProfile, getOutfit, loadFace, loadProfiles, MAX_PROFILES, saveFace, saveOutfit,
  saveProfile, setActiveProfile, type OutfitItem, type Profile,
} from "@/lib/avatar/store";
import { extractFace, FaceError } from "@/lib/avatar/textures";
import { formatPrice } from "@/lib/format";
import type { ProductCardData, ProductDetail, ProductPage, Recommendations } from "@/lib/catalog";

const AvatarScene = dynamic(() => import("@/components/avatar/avatar-scene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-muted"><Loader2 className="animate-spin" /></div>,
});

type Tab = "cuerpo" | "rostro" | "ropa";
type Worn = { item: OutfitItem; product: ProductDetail; kind: GarmentKind };

/** Variante de la talla elegida: la del primer color con stock (es la que se ve en el avatar). */
function wornVariant(w: Worn) {
  const same = w.product.variants.filter((v) => v.size === w.item.size);
  return same.find((v) => v.stock > 0) ?? same[0] ?? w.product.variants[0];
}

/** Talla para probarse: la pedida si hay stock; si no, la recomendada entre las disponibles. */
function pickSize(body: Body, kind: GarmentKind, variants: ProductDetail["variants"], wanted?: string | null) {
  const available = variants.filter((v) => v.stock > 0);
  if (wanted && available.some((v) => v.size === wanted)) return wanted;
  return recommendSize(body, kind, available.length ? available : variants);
}

const closetItemOf = (p: ProductDetail): ClosetItem =>
  ({ slug: p.slug, name: p.name, image: p.images[0]?.url ?? null, template: p.category.garment_template ?? null });

/** Outfit compartido: `?outfit=slug:talla,slug:talla` (solo prendas y tallas, nada del cuerpo ni del rostro). */
function parseOutfit(raw: string): OutfitItem[] {
  return raw.split(",").slice(0, 8).map((part) => {
    const [slug, size] = part.split(":");
    return { slug: slug.trim(), size: size?.trim() || null };
  }).filter((i) => /^[a-z0-9-]{1,200}$/.test(i.slug));
}

/** Otras tallas de la misma prenda que ya están en la bolsa. */
const otherSizesInBag = (w: Worn, cart: CartItem[], variantId: number) =>
  cart.filter((x) => x.slug === w.product.slug && x.variantId !== variantId);

/**
 * Pone en la bolsa la talla que se está probando. Si ya está, no suma otra (la cantidad se cambia en la bolsa).
 * `replace`: quita las otras tallas de la misma prenda (el cliente cambió de talla en el probador).
 */
function addWornToCart(w: Worn, replace = false): boolean {
  const v = wornVariant(w);
  if (!v || v.stock === 0) return false;
  const cart = getCart();
  if (cart.some((x) => x.variantId === v.id)) return true;
  const others = replace ? otherSizesInBag(w, cart, v.id) : [];
  others.forEach((x) => removeFromCart(x.variantId));
  addToCart({ variantId: v.id, slug: w.product.slug, name: w.product.name, brand: w.product.partner.business_name,
    size: v.size, color: v.color_name, price: w.product.price, image: w.product.images[0]?.url ?? null, stock: v.stock,
    store: w.product.partner.slug },
  Math.max(1, ...others.map((x) => x.quantity)));
  return true;
}

const VIEWS: { id: View; label: string }[] = [
  { id: "frente", label: "Frente" }, { id: "perfil", label: "Perfil" }, { id: "espalda", label: "Espalda" },
];

const FIT_PREFS: { key: FitPref; label: string }[] = [
  { key: "ajustado", label: "Ajustada" }, { key: "regular", label: "Regular" }, { key: "holgado", label: "Holgada" },
];

const MEASURES: { key: keyof typeof MEASURE_LIMITS; label: string; hint: string }[] = [
  { key: "chest", label: "Pecho / busto", hint: "Contorno en la parte más ancha del pecho" },
  { key: "waist", label: "Cintura", hint: "Contorno en la parte más angosta del tronco" },
  { key: "belly", label: "Abdomen", hint: "Contorno a la altura del ombligo, en la parte más saliente de la barriga" },
  { key: "hip", label: "Cadera", hint: "Contorno en la parte más ancha de la cadera" },
  { key: "shoulder", label: "Hombros", hint: "De hombro a hombro, por la espalda" },
  { key: "inseam", label: "Entrepierna", hint: "Del piso a la ingle, descalzo" },
  { key: "head", label: "Cabeza", hint: "Contorno sobre las cejas (para gorras)" },
  { key: "foot", label: "Largo del pie", hint: "Del talón a la punta del dedo más largo" },
];

const TONE = { ok: "bg-emerald-50 text-emerald-800 ring-emerald-200", warn: "bg-amber-50 text-amber-900 ring-amber-200", bad: "bg-red-50 text-red-800 ring-red-200" };

/**
 * Campo numérico que solo aplica valores válidos: mientras se escribe ("18" camino a "185") el avatar no
 * cambia; al salir del campo vuelve al último valor aplicado si lo escrito quedó fuera de rango.
 */
function NumberInput({ value, min, max, step = 1, onCommit, onClear, className }: {
  value: number | null; min: number; max: number; step?: number; className?: string;
  onCommit: (v: number) => void; onClear?: () => void;
}) {
  // Texto que se está escribiendo, junto con el valor vigente cuando se escribió: si el valor cambia por
  // otro lado (contextura, estatura), se descarta el texto y se muestra el valor nuevo
  const [draft, setDraft] = useState<{ text: string; value: number | null } | null>(null);
  return (
    <input type="number" inputMode="decimal" min={min} max={max} step={step} className={className}
      value={draft && draft.value === value ? draft.text : (value ?? "")}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const text = e.target.value;
        if (text === "") {
          // vacío mientras se escribe: no cambia nada (salvo campos opcionales como el peso)
          setDraft({ text, value: onClear ? null : value });
          onClear?.();
          return;
        }
        const v = Number(text);
        if (Number.isFinite(v) && v >= min && v <= max) {
          setDraft({ text, value: v });
          onCommit(v);
        } else {
          setDraft({ text, value });
        }
      }} />
  );
}

function FitChip({ fit }: { fit: Fit }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${TONE[fit.tone]}`}>{fit.label}</span>;
}

function conflicts(kind: GarmentKind, other: GarmentKind) {
  const a = SLOT[kind], b = SLOT[other];
  if (a === b) return true;
  return (a === "dress" && (b === "top" || b === "bottom")) || (b === "dress" && (a === "top" || a === "bottom"));
}

type ProfileMode = { kind: "new" | "rename"; name: string; sex: Sex } | { kind: "delete" } | null;

/** Perfiles de avatar: el propio y los de otras personas (para regalar), sin reescribir sus medidas cada vez. */
function ProfileBar({ profiles, current, busy, onSwitch, onCreate, onRename, onDelete }: {
  profiles: Profile[]; current: Profile; busy: boolean;
  onSwitch: (p: Profile) => void; onCreate: (name: string, sex: Sex) => void;
  onRename: (name: string) => void; onDelete: () => void;
}) {
  const [mode, setMode] = useState<ProfileMode>(null);
  // el perfil actual aún sin guardar también se muestra
  const list = current.id ? profiles : [...profiles, current];
  const field = "w-full rounded-xl border border-line bg-paper px-3 py-2 text-sm";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!mode || mode.kind === "delete") return;
    const name = mode.name.trim();
    if (!name) return;
    if (mode.kind === "new") onCreate(name, mode.sex);
    else onRename(name);
    setMode(null);
  }

  return (
    <div className="mt-6 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <p className="text-sm font-bold">Perfiles</p>
      <p className="text-xs text-muted">Guarda las medidas de quien quieras: tú, tu pareja o un amigo a quien le regalarás ropa.</p>
      <div role="group" aria-label="Elegir perfil" className="mt-3 flex flex-wrap gap-2">
        {list.map((p) => {
          const active = p === current || (p.id != null && p.id === current.id);
          return (
            <button key={p.id ?? "nuevo"} type="button" aria-pressed={active} disabled={busy}
              onClick={() => { if (!active) { setMode(null); onSwitch(p); } }}
              className={`max-w-48 truncate rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 disabled:opacity-60 ${active ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
              {active ? current.name : p.name}
            </button>
          );
        })}
        {list.length < MAX_PROFILES && (
          <button type="button" disabled={busy} onClick={() => setMode({ kind: "new", name: "", sex: "female" })}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-fucsia border border-dashed border-fucsia/50 hover:border-fucsia disabled:opacity-60">
            <Plus size={14} /> Nuevo
          </button>
        )}
      </div>

      {mode && mode.kind !== "delete" && (
        <form onSubmit={submit} className="mt-3 space-y-2">
          <label className="block text-xs font-semibold">{mode.kind === "new" ? "Nombre del perfil" : "Nuevo nombre"}
            <input autoFocus maxLength={40} value={mode.name} placeholder="Ej.: Juan, mi hermana"
              onChange={(e) => setMode({ ...mode, name: e.target.value })} className={`mt-1 ${field}`} />
          </label>
          {mode.kind === "new" && (
            <div className="grid grid-cols-2 gap-2">
              {(["female", "male"] as Sex[]).map((sx) => (
                <button key={sx} type="button" aria-pressed={mode.sex === sx} onClick={() => setMode({ ...mode, sex: sx })}
                  className={`rounded-xl py-2 text-sm font-semibold ring-1 ${mode.sex === sx ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
                  {sx === "female" ? "Femenino" : "Masculino"}
                </button>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={!mode.name.trim()}
              className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              {mode.kind === "new" ? "Crear perfil" : "Cambiar nombre"}
            </button>
            <button type="button" onClick={() => setMode(null)} className="rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {mode?.kind === "delete" && (
        <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm ring-1 ring-red-200">
          <p className="text-red-900">Se borrarán las medidas y el rostro de <b>{current.name}</b>.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => { setMode(null); onDelete(); }}
              className="rounded-full bg-red-700 px-4 py-2 text-sm font-bold text-white">Eliminar perfil</button>
            <button type="button" onClick={() => setMode(null)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold ring-1 ring-line">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {!mode && (
        <div className="mt-3 flex gap-4 text-xs font-semibold text-muted">
          <button type="button" disabled={busy} onClick={() => setMode({ kind: "rename", name: current.name, sex: current.body.sex })}
            className="inline-flex items-center gap-1 hover:text-ink"><Pencil size={13} /> Cambiar nombre</button>
          {current.id && (
            <button type="button" disabled={busy} onClick={() => setMode({ kind: "delete" })}
              className="inline-flex items-center gap-1 hover:text-red-700"><Trash2 size={13} /> Eliminar perfil</button>
          )}
        </div>
      )}
    </div>
  );
}

export function Probador() {
  const { user, loading: sessionLoading } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const [body, setBody] = useState<Body | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null); // perfil activo (su cuerpo vigente está en `body`)
  const [profileBusy, setProfileBusy] = useState(false);
  const [face, setFace] = useState<string | null>(null);
  const [faceSaved, setFaceSaved] = useState(false);
  const [worn, setWorn] = useState<Worn[]>([]);
  const [view, setView] = useState<View>("frente");
  const [tab, setTab] = useState<Tab>("cuerpo");
  const [build, setBuild] = useState<Build>("media");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [faceBusy, setFaceBusy] = useState(false);
  const [recs, setRecs] = useState<Recommendations | null>(null);
  const [expanded, setExpanded] = useState(false);

  // Vista ampliada: pantalla completa, se cierra con Esc y bloquea el scroll de la página
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [expanded]);

  // Carga inicial: avatar (cuenta o navegador) + outfit + prenda pedida en ?probar=
  useEffect(() => {
    if (sessionLoading) return;
    let alive = true;
    (async () => {
      const loggedIn = !!user;
      const list = await loadProfiles(loggedIn).catch(() => [] as Profile[]);
      // Sin perfiles en la cuenta: se parte del avatar armado en este navegador (si lo hay)
      const current = list.find((p) => p.id === activeProfileId()) ?? list[0]
        ?? draftProfile("Yo", (loggedIn ? (await loadProfiles(false).catch(() => []))[0]?.body : undefined) ?? defaultBody("female"));
      const savedFace = await loadFace(current, loggedIn).catch(() => null);
      if (!alive) return;
      const b = current.body;
      setProfiles(list);
      setProfile(current);
      setBody(b);
      setFace(savedFace);
      setFaceSaved(!!savedFace);
      let items = getOutfit();
      const probar = params.get("probar");
      const shared = params.get("outfit");
      if (shared) items = parseOutfit(shared);
      if (probar) items = [{ slug: probar, size: params.get("talla") }, ...items.filter((i) => i.slug !== probar)];
      if (probar || shared) setTab("ropa");
      const loadedItems: Worn[] = [];
      for (const it of items) {
        const p = await api<ProductDetail>(`/products/${encodeURIComponent(it.slug)}`).catch(() => null);
        const kind = garmentKind(p?.category.garment_template);
        if (!p || !kind || loadedItems.some((w) => conflicts(w.kind, kind))) continue;
        loadedItems.push({ item: { slug: it.slug, size: pickSize(b, kind, p.variants, it.size) }, product: p, kind });
      }
      if (!alive) return;
      setWorn(loadedItems);
      saveOutfit(loadedItems.map((w) => w.item));
      if (probar || shared) {
        // lo que llega de la ficha o de un link compartido también queda en tu probador
        [...loadedItems].reverse().forEach((w) => addToCloset(closetItemOf(w.product)));
        const first = loadedItems.find((w) => w.item.slug === probar);
        if (first) track("tryon_add", { product: probar!, label: first.item.size ?? undefined });
        router.replace("/probador", { scroll: false });
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionLoading, user?.id]);

  useEffect(() => {
    track("tryon_open");
  }, []);

  // Recomendaciones según lo que llevas puesto (sin nada: ofertas para empezar)
  const wornKey = worn.map((w) => w.item.slug).join(",");
  useEffect(() => {
    let alive = true;
    const load = wornKey
      ? api<Recommendations>(`/recommendations?${new URLSearchParams(wornKey.split(",").map((s) => ["slugs", s]))}`)
      : api<ProductPage>("/products?sort=discount&per_page=8").then((d) => ({ complements: d.items, similar: [], store: [] }));
    load.then((r) => { if (alive) setRecs(r); }).catch(() => null);
    return () => { alive = false; };
  }, [wornKey]);

  const garments: SceneGarment[] = useMemo(() => worn.map((w) => {
    const v = wornVariant(w);
    const front = w.product.images.find((i) => i.view === "front" || i.view === "model") ?? w.product.images[0];
    return {
      spec: { kind: w.kind, sleeve: sleeveFor(w.product.category.garment_template, w.product.name, w.product.style),
        m: v?.measurements ?? {}, name: w.product.name, style: w.product.style ?? undefined },
      // de aquí sale la muestra de tela: el recorte (sin fondo ni modelo) si ya se procesó; si no, la foto original
      image: front ? front.cutout_url ?? front.url : null,
      hex: v?.color_hex ?? "#888888",
    };
  }), [worn]);

  const update = useCallback((patch: Partial<Body>) => setBody((b) => (b ? { ...b, ...patch } : b)), []);

  function setWornItems(next: Worn[]) {
    setWorn(next);
    saveOutfit(next.map((w) => w.item));
  }

  async function addProduct(slug: string) {
    if (!body) return;
    const p = await api<ProductDetail>(`/products/${encodeURIComponent(slug)}`).catch(() => null);
    const kind = garmentKind(p?.category.garment_template);
    if (!p || !kind) return;
    const size = pickSize(body, kind, p.variants);
    track("tryon_add", { product: slug, label: size ?? undefined });
    addToCloset(closetItemOf(p));
    setWornItems([{ item: { slug, size }, product: p, kind },
      ...worn.filter((w) => !conflicts(w.kind, kind))]);
  }

  function takeOff(slug: string) {
    setWornItems(worn.filter((w) => w.item.slug !== slug));
  }

  /** Guarda el perfil activo con el cuerpo vigente (lo crea si es nuevo) y lo deja como activo. */
  async function persist(p: Profile = { ...profile!, body: body! }): Promise<Profile> {
    const saved = await saveProfile(p, !!user);
    setProfiles((list) => (list.some((x) => x.id === saved.id) ? list.map((x) => (x.id === saved.id ? saved : x)) : [...list, saved]));
    setProfile(saved);
    setActiveProfile(saved.id);
    return saved;
  }

  async function onSave() {
    if (!body || !profile) return;
    setSaving(true);
    setMsg(null);
    try {
      await persist();
      setMsg({ kind: "ok", text: user ? "Avatar guardado en tu cuenta." : "Avatar guardado en este navegador. Ingresa para tenerlo en todos tus dispositivos." });
    } catch {
      setMsg({ kind: "error", text: "No pudimos guardar tu avatar. Revisa que las medidas sean válidas." });
    } finally {
      setSaving(false);
    }
  }

  /** Muestra otro perfil: antes se guardan las medidas del actual para no perder cambios. */
  async function showProfile(next: Profile, saveCurrent = true) {
    setProfileBusy(true);
    setMsg(null);
    try {
      if (saveCurrent && body && profile) await persist();
      const nextFace = await loadFace(next, !!user).catch(() => null);
      setProfile(next);
      setBody(next.body);
      setBuild("media");
      setFace(nextFace);
      setFaceSaved(!!nextFace);
      setActiveProfile(next.id);
    } catch {
      setMsg({ kind: "error", text: "No pudimos guardar el perfil actual. Revisa que las medidas sean válidas." });
    } finally {
      setProfileBusy(false);
    }
  }

  async function onCreateProfile(name: string, sex: Sex) {
    setProfileBusy(true);
    setMsg(null);
    try {
      if (body && profile) await persist();
      const created = await saveProfile(draftProfile(name, defaultBody(sex)), !!user);
      setProfiles((list) => [...list, created]);
      setProfileBusy(false);
      await showProfile(created, false);
      setTab("cuerpo");
      setMsg({ kind: "ok", text: `Perfil "${created.name}" creado. Ajusta sus medidas y guárdalo.` });
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? e.message : "No pudimos crear el perfil." });
      setProfileBusy(false);
    }
  }

  async function onRenameProfile(name: string) {
    if (!profile || !body) return;
    if (!profile.id) {
      setProfile({ ...profile, name }); // aún sin guardar: el nombre se guarda con el perfil
      return;
    }
    try {
      await persist({ ...profile, name, body });
    } catch {
      setMsg({ kind: "error", text: "No pudimos cambiar el nombre." });
    }
  }

  async function onDeleteProfile() {
    if (!profile?.id) return;
    setProfileBusy(true);
    try {
      await deleteProfile(profile.id, !!user);
      const rest = profiles.filter((p) => p.id !== profile.id);
      setProfiles(rest);
      setProfileBusy(false);
      await showProfile(rest[0] ?? draftProfile("Yo", defaultBody(profile.body.sex)), false);
      setMsg({ kind: "ok", text: `Perfil "${profile.name}" eliminado.` });
    } catch {
      setMsg({ kind: "error", text: "No pudimos eliminar el perfil." });
      setProfileBusy(false);
    }
  }

  async function onFaceFile(file: File | undefined) {
    if (!file) return;
    setFaceBusy(true);
    setMsg(null);
    try {
      const { dataUrl, skin } = await extractFace(file);
      setFace(dataUrl);
      setFaceSaved(false);
      update({ skin });
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof FaceError ? e.message : "No pudimos procesar la foto. Prueba con otra." });
    } finally {
      setFaceBusy(false);
    }
  }

  async function onKeepFace() {
    if (!body || !face) return;
    setFaceBusy(true);
    try {
      const saved = await persist();
      await saveFace(saved.id!, face, !!user);
      setProfile({ ...saved, hasFace: true });
      setFaceSaved(true);
      setMsg({ kind: "ok", text: user ? "Rostro guardado en tu cuenta. Puedes borrarlo cuando quieras." : "Rostro guardado solo en este navegador." });
    } catch {
      setMsg({ kind: "error", text: "No pudimos guardar tu rostro." });
    } finally {
      setFaceBusy(false);
    }
  }

  async function onDeleteFace() {
    setFaceBusy(true);
    if (profile?.id) await saveFace(profile.id, null, !!user).catch(() => null);
    if (profile) setProfile({ ...profile, hasFace: false });
    setFace(null);
    setFaceSaved(false);
    setFaceBusy(false);
    setMsg({ kind: "ok", text: "Rostro borrado." });
  }

  if (!body || !profile) {
    return <div className="grid h-[60vh] place-items-center text-muted"><Loader2 className="animate-spin" /></div>;
  }

  return (
    // minmax(0, …) y min-w-0: el canvas 3D conserva el ancho de la vista ampliada hasta que se redimensiona;
    // sin esto la columna crece para contenerlo y ya no vuelve a encogerse al salir
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* sin sticky al ampliar: sticky crea un contexto de apilamiento y el encabezado quedaría encima */}
      <section aria-label="Tu avatar" className={expanded ? "min-w-0" : "min-w-0 lg:sticky lg:top-40 lg:self-start"}>
        {/* foco con Tab y flechas ← → para girar: no hace falta arrastrar (RF14) */}
        <div
          role={expanded ? "dialog" : "group"}
          aria-modal={expanded || undefined}
          aria-label={expanded ? "Avatar ampliado" : "Avatar 3D. Usa las flechas izquierda y derecha para girarlo"}
          aria-keyshortcuts="ArrowLeft ArrowRight"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const i = VIEWS.findIndex((v) => v.id === view);
            setView(VIEWS[(i + (e.key === "ArrowRight" ? 1 : VIEWS.length - 1)) % VIEWS.length].id);
          }}
          className={expanded
            ? "fixed inset-0 z-[60] bg-gradient-to-b from-surface to-[#eef0f4]"
            : "relative h-[62vh] min-h-[440px] overflow-hidden rounded-[2rem] bg-gradient-to-b from-surface to-[#eef0f4] ring-1 ring-line"}>
          <AvatarScene body={body} face={face} garments={garments} view={view} />
          <button type="button" onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Cerrar vista ampliada (Esc)" : "Ampliar avatar"}
            className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-surface/90 px-3 py-2 text-sm font-semibold shadow ring-1 ring-line backdrop-blur hover:ring-ink">
            {expanded ? <><Minimize2 size={16} /> Cerrar <kbd className="rounded border border-line px-1 text-[10px] text-muted">Esc</kbd></> : <><Maximize2 size={16} /> Ampliar</>}
          </button>
          <div className="absolute inset-x-0 bottom-4 flex justify-center">
            <div role="group" aria-label="Girar avatar" className="inline-flex rounded-full bg-surface/90 p-1 shadow ring-1 ring-line backdrop-blur">
              {VIEWS.map((v) => (
                <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}
                  className={`rounded-full px-5 py-2 text-sm font-semibold ${view === v.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
          <p className="absolute left-4 top-4 rounded-full bg-surface/90 px-3 py-1 text-xs text-muted ring-1 ring-line">
            Arrastra o usa ← → para girar
          </p>
        </div>
        {!expanded && (
          <ClosetStrip worn={worn.map((w) => w.item.slug)} onWear={(slug) => { addProduct(slug); setTab("ropa"); }} onTakeOff={takeOff} />
        )}
      </section>

      <section aria-label="Configura tu avatar" className="min-w-0">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Probador virtual</h1>
        <p className="mt-2 text-muted">Ajusta tu avatar con tus medidas y mira cómo te queda cada talla.</p>

        <ProfileBar profiles={profiles} current={profile} busy={profileBusy || saving}
          onSwitch={(p) => showProfile(p)} onCreate={onCreateProfile} onRename={onRenameProfile} onDelete={onDeleteProfile} />

        <div role="tablist" className="mt-6 grid grid-cols-3 rounded-2xl bg-surface p-1 ring-1 ring-line">
          {([["cuerpo", "Mi cuerpo", User], ["rostro", "Mi rostro", Camera], ["ropa", "Mi ropa", Shirt]] as const).map(([id, label, Icon]) => (
            <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold ${tab === id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>
              <Icon size={16} /> {label}{id === "ropa" && worn.length > 0 && ` (${worn.length})`}
            </button>
          ))}
        </div>

        {msg && <div className="mt-4"><Notice kind={msg.kind}>{msg.text}</Notice></div>}

        {tab === "cuerpo" && (
          <div className="mt-6 space-y-6">
            <fieldset>
              <legend className="text-sm font-bold">Cuerpo</legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["female", "male"] as Sex[]).map((s) => (
                  <button key={s} type="button" aria-pressed={body.sex === s}
                    onClick={() => setBody(estimateBody(s,
                      // la estatura base sigue al sexo; una estatura elegida a mano se respeta
                      body.height === DEFAULT_HEIGHT[body.sex] ? DEFAULT_HEIGHT[s] : body.height, body.weight, build, {
                      ...body,
                      // el peinado por defecto sigue al sexo; uno elegido a mano se respeta
                      hair_style: body.hair_style === (body.sex === "female" ? "long" : "short") ? undefined : body.hair_style,
                    }))}
                    className={`rounded-xl py-2.5 text-sm font-semibold ring-1 ${body.sex === s ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
                    {s === "female" ? "Femenino" : "Masculino"}
                  </button>
                ))}
              </div>
            </fieldset>

            <button type="button" role="switch" aria-checked={!!body.seated} onClick={() => update({ seated: !body.seated })}
              className="flex w-full items-center gap-4 rounded-2xl bg-surface p-4 text-left ring-1 ring-line hover:ring-ink">
              <Accessibility size={24} className="shrink-0" />
              <span className="flex-1">
                <span className="block font-semibold">Uso silla de ruedas</span>
                <span className="block text-sm text-muted">Te mostramos en la silla y te decimos cómo queda cada prenda.</span>
              </span>
              <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${body.seated ? "bg-fucsia" : "bg-line"}`}>
                <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${body.seated ? "left-6" : "left-1"}`} />
              </span>
            </button>

            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm font-semibold">Altura (cm)
                <NumberInput min={MEASURE_LIMITS.height[0]} max={MEASURE_LIMITS.height[1]} value={body.height}
                  onCommit={(h) => setBody((b) => (b ? withHeight(b, h) : b))}
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2.5 font-normal" />
              </label>
              <label className="block text-sm font-semibold">Peso (kg, opcional)
                <NumberInput min={25} max={250} value={body.weight}
                  onClear={() => update({ weight: null })}
                  // con el peso se recalculan las medidas (contornos según el IMC)
                  onCommit={(w) => setBody((b) => (b ? estimateBody(b.sex, b.height, w, build, b) : b))}
                  className="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2.5 font-normal" />
              </label>
            </div>

            <fieldset>
              <legend className="text-sm font-bold">Contextura</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(["delgada", "media", "robusta"] as Build[]).map((b) => (
                  <button key={b} type="button" aria-pressed={build === b} onClick={() => {
                      // elegir contextura recalcula las medidas al toque
                      setBuild(b);
                      setBody(estimateBody(body.sex, body.height, body.weight, b, body));
                    }}
                    className={`rounded-xl py-2.5 text-sm font-semibold capitalize ring-1 ${build === b ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
                    {b}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setBody(estimateBody(body.sex, body.height, body.weight, build, body))}
                className="mt-3 text-sm font-semibold text-fucsia hover:underline">
                Calcular mis medidas con altura, peso y contextura
              </button>
            </fieldset>

            <fieldset>
              <legend className="text-sm font-bold">¿Cómo te gusta que te quede la ropa?</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {FIT_PREFS.map((f) => (
                  <button key={f.key} type="button" aria-pressed={(body.fit_pref ?? "regular") === f.key}
                    onClick={() => update({ fit_pref: f.key })}
                    className={`rounded-xl py-2.5 text-sm font-semibold ring-1 ${(body.fit_pref ?? "regular") === f.key ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">Con esto elegimos tu talla recomendada. No cambia tus medidas.</p>
            </fieldset>

            <details className="rounded-2xl bg-surface p-4 ring-1 ring-line" open>
              <summary className="cursor-pointer font-bold">Medidas exactas (cm)</summary>
              <p className="mt-1 text-xs text-muted">Con una cinta métrica, sin apretar. Son las que usamos para recomendarte la talla.</p>
              <div className="mt-4 grid grid-cols-2 gap-4">
                {MEASURES.map((m) => (
                  <label key={m.key} className="block text-sm font-semibold" title={m.hint}>{m.label}
                    <NumberInput step={0.5} min={MEASURE_LIMITS[m.key][0]} max={MEASURE_LIMITS[m.key][1]} value={body[m.key] as number}
                      onCommit={(v) => update({ [m.key]: v } as Partial<Body>)}
                      className="mt-1.5 w-full rounded-xl border border-line bg-paper px-3 py-2 font-normal tabular-nums" />
                    <span className="mt-1 block text-xs font-normal text-muted">{m.hint}</span>
                  </label>
                ))}
              </div>
            </details>

            <fieldset>
              <legend className="text-sm font-bold">Tono de piel</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {[...new Set([...SKIN_TONES, body.skin])].map((c) => (
                  <button key={c} type="button" aria-label={`Tono ${c}`} aria-pressed={body.skin === c} onClick={() => update({ skin: c })}
                    className={`size-9 rounded-full ring-2 ring-offset-2 ${body.skin === c ? "ring-ink" : "ring-transparent"}`} style={{ background: c }} />
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-bold">Cabello</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {HAIR_COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={body.hair_color === c} onClick={() => update({ hair_color: c })}
                    className={`size-8 rounded-full ring-2 ring-offset-2 ${body.hair_color === c ? "ring-ink" : "ring-transparent"}`} style={{ background: c }} />
                ))}
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {([["short", "Corto"], ["long", "Largo"], ["bun", "Moño"], ["none", "Sin cabello"]] as [HairStyle, string][]).map(([s, label]) => (
                  <button key={s} type="button" aria-pressed={body.hair_style === s} onClick={() => update({ hair_style: s })}
                    className={`rounded-xl py-2 text-sm font-semibold ring-1 ${body.hair_style === s ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>

            <button type="button" onClick={onSave} disabled={saving}
              className="w-full rounded-full bg-fucsia py-3.5 font-bold text-white hover:bg-fucsia-dark disabled:opacity-60">
              {saving ? "Guardando…" : profile.name === "Yo" ? "Guardar mi avatar" : `Guardar el avatar de ${profile.name}`}
            </button>
            {!user && (
              <p className="text-center text-sm text-muted">
                <Link href="/ingresar?next=/probador" className="font-semibold text-ink underline">Ingresa</Link> para guardarlo en tu cuenta.
              </p>
            )}
          </div>
        )}

        {tab === "rostro" && (
          <div className="mt-6 space-y-5">
            <div className="flex items-center gap-5">
              <div className="relative size-28 shrink-0 overflow-hidden rounded-full bg-surface ring-1 ring-line" style={{ background: body.skin }}>
                {/* data URL local (recorte del rostro en memoria): next/image no aplica */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {face && <img src={face} alt="Tu rostro recortado" className="h-full w-full object-cover" />}
              </div>
              <p className="text-sm text-muted">
                Sube una foto de frente, con buena luz y sin lentes oscuros. Recortamos tu rostro y tomamos tu tono de piel.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full bg-ink py-3 text-sm font-bold text-white">
                {faceBusy ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />} Subir foto
                <input type="file" accept="image/*" className="sr-only" disabled={faceBusy} onChange={(e) => onFaceFile(e.target.files?.[0])} />
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-full py-3 text-sm font-bold ring-1 ring-ink">
                <Camera size={18} /> Tomar selfie
                <input type="file" accept="image/*" capture="user" className="sr-only" disabled={faceBusy} onChange={(e) => onFaceFile(e.target.files?.[0])} />
              </label>
            </div>
            <div className="rounded-2xl bg-surface p-4 text-sm ring-1 ring-line">
              <p className="font-bold">Tu foto es privada</p>
              <p className="mt-1 text-muted">
                La foto se procesa en tu dispositivo y no se sube a internet. Solo guardamos el recorte de tu rostro si tú lo decides, y lo puedes borrar cuando quieras.
              </p>
            </div>
            {face && !faceSaved && (
              <button type="button" onClick={onKeepFace} disabled={faceBusy}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-fucsia py-3.5 font-bold text-white hover:bg-fucsia-dark disabled:opacity-60">
                <Check size={18} /> {user ? "Guardar mi rostro en mi cuenta" : "Guardar mi rostro en este navegador"}
              </button>
            )}
            {face && (
              <button type="button" onClick={onDeleteFace} disabled={faceBusy}
                className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-bold text-red-700 ring-1 ring-red-200 hover:bg-red-50">
                <Trash2 size={16} /> Borrar mi rostro
              </button>
            )}
          </div>
        )}

        {tab === "ropa" && (
          <div className="mt-6 space-y-4">
            {worn.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => setWornItems([])}
                  className="text-sm font-semibold text-fucsia hover:underline">
                  Quitar toda la ropa
                </button>
                <ShareOutfit worn={worn} />
              </div>
            )}
            {worn.length === 0 && (
              <p className="rounded-2xl border border-dashed border-line p-6 text-center text-muted">
                Aún no te pruebas nada. Toca una prenda de tu probador (bajo el avatar) o elige una de abajo.
              </p>
            )}
            {worn.map((w) => {
              const sizes = w.product.variants.filter((v, i, all) => all.findIndex((x) => x.size === v.size) === i);
              const current = sizes.find((v) => v.size === w.item.size) ?? sizes[0];
              const fit = evaluateFit(body, w.kind, current?.measurements ?? {});
              const rec = recommendSize(body, w.kind, sizes);
              const note = prefNote(body, w.kind);
              const img = w.product.images[0];
              const tips = body.seated ? seatedTips(w.kind, w.product.adaptive ?? [], fit.details.find((d) => d.part === "Largo")?.ease ?? null) : [];
              return (
                <article key={w.item.slug} className="flex gap-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
                  <Link href={`/p/${w.product.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-paper">
                    {img && <Image src={img.url} alt={img.alt} fill sizes="96px" className="object-contain p-1" />}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold leading-snug">{w.product.name}</p>
                        <p className="text-sm text-muted">{formatPrice(w.product.price)}</p>
                      </div>
                      <button type="button" aria-label="Quitar prenda" onClick={() => setWornItems(worn.filter((x) => x !== w))}
                        className="rounded-full p-1.5 text-muted hover:bg-paper hover:text-ink"><Trash2 size={16} /></button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {sizes.map((v) => (
                        <button key={v.size} type="button" aria-pressed={v.size === current?.size} disabled={sizeStock(w, v.size) === 0}
                          onClick={() => {
                            track("tryon_add", { product: w.item.slug, label: v.size });
                            setWornItems(worn.map((x) => (x === w ? { ...x, item: { ...x.item, size: v.size } } : x)));
                          }}
                          title={sizeStock(w, v.size) === 0 ? "Talla agotada" : undefined}
                          className={`relative min-w-10 rounded-lg px-2.5 py-1.5 text-sm font-semibold ring-1 disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted disabled:line-through disabled:decoration-2 ${v.size === current?.size ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink disabled:hover:ring-line"}`}>
                          {v.size}
                          {v.size === rec && <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-fucsia ring-2 ring-surface" title="Tu talla recomendada" />}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                      <FitChip fit={fit} />
                      {rec && (
                        <span className="text-muted">
                          Tu talla recomendada: <b className="text-ink">{rec}</b>{sizeStock(w, rec) === 0 && " (agotada)"}
                          {note && `, ${note}`}
                        </span>
                      )}
                    </div>
                    {rec && sizeStock(w, rec) === 0 && (
                      <div className="mt-2">
                        <StockAlert slug={w.product.slug} variants={w.product.variants} label={`Avísame cuando vuelva la talla ${rec}`}
                          preferred={w.product.variants.find((v) => v.size === rec && v.stock === 0)?.id} />
                      </div>
                    )}
                    <BagButton w={w} />
                    <div className="mt-2">
                      <SpeakButton label="Escuchar cómo te queda"
                        text={`${w.product.name}, talla ${current?.size ?? ""}. ${describeFit(fit)}${rec ? ` Tu talla recomendada es ${rec}${note ? `, ${note}` : ""}.` : ""}${tips.length ? ` En la silla: ${tips.join(" ")}` : ""}`} />
                    </div>
                    {tips.length > 0 && (
                      <div className="mt-3 rounded-xl bg-paper p-3 text-xs">
                        <p className="flex items-center gap-1.5 font-semibold"><Accessibility size={14} /> En la silla de ruedas</p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted">
                          {tips.map((t) => <li key={t}>{t}</li>)}
                        </ul>
                      </div>
                    )}
                    {fit.details.length > 1 && (
                      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                        {fit.details.map((d) => (
                          <div key={d.part} className="contents">
                            <dt className="text-muted">{d.part}</dt>
                            <dd className={d.tone === "bad" ? "font-semibold text-fucsia-dark" : d.tone === "warn" ? "font-semibold text-ink" : "text-ink"}>
                              {d.label}
                              {d.ease != null && d.part !== "Largo" && (
                                <span className="text-muted"> ({d.ease >= 0 ? "+" : ""}{d.ease.toFixed(1).replace(".0", "")} cm)</span>
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                </article>
              );
            })}

            {worn.length > 1 && <BuyAll worn={worn} />}

            {recs && (
              <div className="space-y-6 pt-4">
                <TryRow title={worn.length ? "Complementa tu outfit" : "Pruébate algo"} items={recs.complements} onTry={addProduct} />
                <TryRow title="Más opciones similares" items={recs.similar} onTry={addProduct} />
                <TryRow title={`Más de ${recs.store[0]?.brand ?? "esta tienda"}`} items={recs.store} onTry={addProduct} />
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/** Las prendas que juntaste mientras navegabas: tocar una te la pone o te la quita. */
function ClosetStrip({ worn, onWear, onTakeOff }: {
  worn: string[]; onWear: (slug: string) => void; onTakeOff: (slug: string) => void;
}) {
  const closet = useCloset();
  return (
    <div className="mt-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 font-bold"><Hanger size={20} /> Tu probador{closet.length > 0 && ` (${closet.length})`}</h2>
        {closet.length > 0 && <p className="text-xs text-muted">Toca una prenda para ponértela o quitártela</p>}
      </div>
      {closet.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          Mientras miras la tienda, toca el gancho de las prendas que te gusten: aparecerán aquí para que te las
          pruebes juntas. <Link href="/" className="font-semibold text-ink underline">Ver la tienda</Link>
        </p>
      ) : (
        <ul className="mt-3 flex gap-3 overflow-x-auto px-1.5 pb-1 pt-1.5 [scrollbar-width:thin]">
          {closet.map((c) => {
            const on = worn.includes(c.slug);
            return (
              <li key={c.slug} className="relative shrink-0">
                <button type="button" aria-pressed={on} onClick={() => (on ? onTakeOff(c.slug) : onWear(c.slug))}
                  aria-label={on ? `Quitarte ${c.name}` : `Ponerte ${c.name}`} title={c.name}
                  className={`relative block size-20 overflow-hidden rounded-xl bg-paper ring-2 ${on ? "ring-fucsia" : "ring-line hover:ring-ink"}`}>
                  {c.image && <Image src={c.image} alt="" fill sizes="80px" className="object-contain p-1" />}
                  {on && (
                    <span className="absolute bottom-1 left-1 flex items-center gap-0.5 rounded-full bg-fucsia px-1.5 py-0.5 text-[10px] font-bold text-white">
                      <Check size={10} strokeWidth={3} /> Puesta
                    </span>
                  )}
                </button>
                <button type="button" onClick={() => { removeFromCloset(c.slug); if (on) onTakeOff(c.slug); }}
                  aria-label={`Sacar ${c.name} de tu probador`}
                  className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-surface text-muted shadow ring-1 ring-line hover:text-ink">
                  <X size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Fila de recomendaciones dentro del probador: tocar una prenda te la pone. */
function TryRow({ title, items, onTry }: { title: string; items: ProductCardData[]; onTry: (slug: string) => void }) {
  if (!items.length) return null;
  return (
    <section aria-label={title}>
      <h2 className="font-bold">{title}</h2>
      <ul className="mt-3 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
        {items.map((p) => (
          <li key={p.id} className="w-28 shrink-0">
            <button type="button" onClick={() => onTry(p.slug)} title={`Probarme ${p.name}`}
              className="group block w-full text-left">
              <span className="relative block aspect-square overflow-hidden rounded-xl bg-surface ring-1 ring-line group-hover:ring-ink">
                {p.image && <Image src={p.image.url} alt="" fill sizes="112px" className="object-contain p-1.5" />}
                <span className="absolute inset-x-1 bottom-1 rounded-full bg-ink/85 py-0.5 text-center text-[11px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  Probármelo
                </span>
              </span>
              <span className="mt-1.5 line-clamp-1 text-xs">{p.name}</span>
              <span className="text-xs font-bold">{formatPrice(p.price)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Compartir el outfit: un link con las prendas y tallas (sin cuerpo ni rostro). */
function ShareOutfit({ worn }: { worn: Worn[] }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = () => `${location.origin}/probador?outfit=${worn.map((w) => `${w.item.slug}:${w.item.size ?? ""}`).join(",")}`;
  const text = `Mira este outfit en ${SITE.name} y pruébatelo en tu avatar`;

  async function onShare() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Mi outfit", text, url: link() });
        track("share_outfit", { label: "native" });
      } catch {
        // canceló el menú de compartir
      }
      return;
    }
    setOpen((v) => !v);
  }

  return (
    <div className="relative">
      <button type="button" onClick={onShare} aria-expanded={open}
        className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ring-line hover:ring-ink">
        <Share2 size={15} /> Compartir outfit
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-72 space-y-2 rounded-2xl bg-surface p-3 shadow-xl ring-1 ring-line">
          <a href={`https://wa.me/?text=${encodeURIComponent(`${text}: ${link()}`)}`} target="_blank" rel="noopener noreferrer"
            onClick={() => track("share_outfit", { label: "whatsapp" })}
            className="block rounded-xl bg-[#1f8a4c] px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-[#18723e]">
            Enviar por WhatsApp
          </a>
          <button type="button" className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold ring-1 ring-line hover:ring-ink"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link());
                setCopied(true);
                track("share_outfit", { label: "copy" });
              } catch {
                // sin permiso de portapapeles
              }
            }}>
            {copied ? "¡Link copiado!" : "Copiar link"}
          </button>
          <p className="text-xs text-muted">Solo se comparten las prendas y sus tallas: tu cuerpo y tu rostro no salen de aquí.</p>
        </div>
      )}
    </div>
  );
}

function sizeStock(w: Worn, size: string): number {
  return w.product.variants.filter((v) => v.size === size).reduce((n, v) => n + v.stock, 0);
}

/** Agregar a la bolsa la talla que se está probando. */
function BagButton({ w }: { w: Worn }) {
  const cart = useCart();
  const v = wornVariant(w);
  if (!v) return null;
  if (v.stock === 0) {
    return (
      <div className="mt-3 space-y-2">
        <p className="text-sm font-semibold text-muted">Agotada en todas las tallas.</p>
        <StockAlert slug={w.product.slug} variants={w.product.variants} preferred={v.id} label="Avísame cuando vuelva" />
      </div>
    );
  }
  if (cart.some((x) => x.variantId === v.id)) {
    return (
      <Link href="/carrito" className="mt-3 flex w-fit items-center gap-1.5 text-sm font-semibold text-emerald-800">
        <Check size={16} /> Talla {v.size} en tu bolsa · <span className="underline">Ir a pagar</span>
      </Link>
    );
  }
  const others = otherSizesInBag(w, cart, v.id);
  const primary = "flex items-center gap-2 rounded-full bg-fucsia px-4 py-2 text-sm font-bold text-white hover:bg-fucsia-dark";
  if (others.length) {
    return (
      <div className="mt-3 space-y-2">
        <p className="text-sm">En tu bolsa ya tienes la talla <b>{others.map((x) => x.size).join(" y ")}</b>.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => addWornToCart(w, true)} className={primary}>
            <ShoppingBag size={16} /> Cambiar a talla {v.size}
          </button>
          <button type="button" onClick={() => addWornToCart(w)}
            className="rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line hover:ring-ink">
            Llevar las dos
          </button>
        </div>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => addWornToCart(w)} className={`mt-3 ${primary}`}>
      <ShoppingBag size={16} /> Agregar talla {v.size} a la bolsa
    </button>
  );
}

/** Todo el outfit a la bolsa de una vez. */
function BuyAll({ worn }: { worn: Worn[] }) {
  const router = useRouter();
  const cart = useCart();
  const available = worn.filter((w) => (wornVariant(w)?.stock ?? 0) > 0);
  const missing = available.filter((w) => !cart.some((x) => x.variantId === wornVariant(w)?.id));
  const total = available.reduce((n, w) => n + Number(w.product.price), 0);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink p-4 text-white">
      <p className="text-sm">
        <span className="block font-bold">Todo el outfit: {formatPrice(total)}</span>
        {available.length < worn.length && <span className="opacity-75">Sin las tallas agotadas</span>}
      </p>
      <button type="button" disabled={!available.length}
        // Lo que se ve en el avatar es lo que se compra: si había otra talla de la misma prenda, se cambia
        onClick={() => { missing.forEach((w) => addWornToCart(w, true)); router.push("/carrito"); }}
        className="rounded-full bg-fucsia px-5 py-2.5 font-bold hover:bg-fucsia-dark disabled:opacity-50">
        {missing.length ? "Agregar todo y pagar" : "Ir a pagar"}
      </button>
    </div>
  );
}
