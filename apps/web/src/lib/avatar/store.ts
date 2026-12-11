// Persistencia de los perfiles de avatar y del outfit.
// Un usuario puede tener varios perfiles (el suyo, el de un amigo a quien le regala ropa…).
// Con sesión: se guardan en la cuenta (API). Sin sesión: en este navegador (localStorage).
import { api, ApiError } from "@/lib/api";
import { defaultBody, type Body } from "./body";

const PROFILES_KEY = "pruebatelo.avatars";
const ACTIVE_KEY = "pruebatelo.avatar.active";
const LEGACY_AVATAR_KEY = "pruebatelo.avatar"; // versiones con un solo avatar
const LEGACY_FACE_KEY = "pruebatelo.face";
const faceKey = (id: string) => `pruebatelo.face.${id}`; // solo si el cliente acepta guardarlo en este dispositivo
const OUTFIT_KEY = "pruebatelo.outfit";

export const MAX_PROFILES = 6;

/** `id` null: perfil nuevo que aún no se guardó. */
export type Profile = { id: string | null; name: string; body: Body; hasFace: boolean };

export type OutfitItem = { slug: string; size: string | null };

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // almacenamiento lleno o bloqueado: el probador sigue funcionando en memoria
  }
}

/** Avatares guardados antes de que existiera una medida nueva (abdomen): se completa con una estimación. */
function withDefaults(b: Body): Body {
  return { ...b, weight: b.weight ?? null, seated: b.seated ?? false, fit_pref: b.fit_pref ?? "regular", belly: b.belly ?? Math.round(b.waist * 1.03 * 10) / 10 };
}

// ---------------------------------------------------------------------------------------------
// Perfiles en este navegador (sin sesión)

type LocalProfile = { id: string; name: string; body: Body };

function localList(): LocalProfile[] {
  const list = read<LocalProfile[]>(PROFILES_KEY);
  if (list) return list;
  // Avatar único de versiones anteriores → perfil "Yo"
  const legacy = read<Body>(LEGACY_AVATAR_KEY);
  if (!legacy) return [];
  const id = crypto.randomUUID();
  const face = read<string>(LEGACY_FACE_KEY);
  if (face) write(faceKey(id), face);
  const migrated = [{ id, name: "Yo", body: legacy }];
  write(PROFILES_KEY, migrated);
  write(LEGACY_AVATAR_KEY, null);
  write(LEGACY_FACE_KEY, null);
  return migrated;
}

const fromLocal = (p: LocalProfile): Profile =>
  ({ id: p.id, name: p.name, body: withDefaults(p.body), hasFace: read<string>(faceKey(p.id)) != null });

// ---------------------------------------------------------------------------------------------
// Perfiles en la cuenta

type Remote = Body & { id: number; name: string; has_face: boolean };

function fromRemote(r: Remote): Profile {
  const { id, name, has_face, ...body } = r;
  return { id: String(id), name, body: withDefaults(body), hasFace: has_face };
}

const payload = (p: Profile) => JSON.stringify({ ...p.body, name: p.name });

// ---------------------------------------------------------------------------------------------
// API común

/** Perfiles guardados (cuenta o navegador), en orden de creación. */
export async function loadProfiles(loggedIn: boolean): Promise<Profile[]> {
  if (loggedIn) return (await api<Remote[]>("/avatars")).map(fromRemote);
  return localList().map(fromLocal);
}

/** Perfil para empezar cuando no hay ninguno guardado. */
export function draftProfile(name = "Yo", body: Body = defaultBody("female")): Profile {
  return { id: null, name, body, hasFace: false };
}

export const activeProfileId = () => read<string>(ACTIVE_KEY);
export const setActiveProfile = (id: string | null) => write(ACTIVE_KEY, id);

/** Crea o actualiza el perfil. Devuelve el perfil guardado (con su id). */
export async function saveProfile(p: Profile, loggedIn: boolean): Promise<Profile> {
  if (loggedIn) {
    const r = p.id
      ? await api<Remote>(`/avatars/${p.id}`, { method: "PUT", body: payload(p) })
      : await api<Remote>("/avatars", { method: "POST", body: payload(p) });
    return fromRemote(r);
  }
  const list = localList();
  const id = p.id ?? crypto.randomUUID();
  const saved = { id, name: p.name, body: p.body };
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list[i] = saved;
  else {
    if (list.length >= MAX_PROFILES) throw new ApiError(409, `Puedes tener hasta ${MAX_PROFILES} perfiles de avatar`);
    list.push(saved);
  }
  write(PROFILES_KEY, list);
  return fromLocal(saved);
}

export async function deleteProfile(id: string, loggedIn: boolean) {
  if (loggedIn) {
    await api(`/avatars/${id}`, { method: "DELETE" });
    return;
  }
  write(PROFILES_KEY, localList().filter((x) => x.id !== id));
  write(faceKey(id), null);
}

/** Rostro guardado del perfil (data URL), si lo tiene. */
export async function loadFace(p: Profile, loggedIn: boolean): Promise<string | null> {
  if (!p.id || !p.hasFace) return null;
  if (!loggedIn) return read<string>(faceKey(p.id));
  const res = await fetch(`/api/avatars/${p.id}/face`, { credentials: "same-origin" });
  return res.ok ? blobToDataUrl(await res.blob()) : null;
}

/** Guarda (o borra, con null) el rostro de un perfil ya guardado. Guardarlo implica consentimiento. */
export async function saveFace(id: string, dataUrl: string | null, loggedIn: boolean) {
  if (!loggedIn) {
    write(faceKey(id), dataUrl);
    return;
  }
  if (!dataUrl) {
    await api(`/avatars/${id}/face`, { method: "DELETE" });
    return;
  }
  const blob = await (await fetch(dataUrl)).blob();
  const form = new FormData();
  form.append("file", blob, "rostro.png");
  const res = await fetch(`/api/avatars/${id}/face`, { method: "PUT", body: form, credentials: "same-origin" });
  if (!res.ok) throw new ApiError(res.status, "No pudimos guardar tu rostro.");
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

// ---------------------------------------------------------------------------------------------
// Outfit

// La ropa elegida dura solo mientras la pestaña esté abierta: en cada visita nueva el avatar empieza
// en ropa interior (sessionStorage, no localStorage)
export function getOutfit(): OutfitItem[] {
  try {
    localStorage.removeItem(OUTFIT_KEY); // versiones anteriores la guardaban de forma permanente
    const raw = sessionStorage.getItem(OUTFIT_KEY);
    return raw ? (JSON.parse(raw) as OutfitItem[]) : [];
  } catch {
    return [];
  }
}
export function saveOutfit(items: OutfitItem[]) {
  try {
    sessionStorage.setItem(OUTFIT_KEY, JSON.stringify(items));
  } catch {
    // almacenamiento bloqueado: el probador sigue funcionando en memoria
  }
}
