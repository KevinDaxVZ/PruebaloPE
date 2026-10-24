// Copia el runtime WASM de MediaPipe a public/ para servirlo desde nuestro dominio
// (la foto del rostro se procesa en el navegador y no se depende de un CDN externo).
import { cpSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const pkgDir = join(process.cwd(), "node_modules", "@mediapipe", "tasks-vision");
const dest = join(process.cwd(), "public", "mediapipe");
mkdirSync(dest, { recursive: true });
cpSync(join(pkgDir, "wasm"), dest, { recursive: true });
console.log("MediaPipe wasm copiado a public/mediapipe");
