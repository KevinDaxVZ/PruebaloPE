import { CookieSettingsLink } from "@/components/analytics/consent-banner";
import { SITE } from "@/lib/site";

export const metadata = { title: "Política de cookies" };

const ROWS = [
  ["Necesarias", "access_token, refresh_token", "Mantener tu sesión iniciada de forma segura.", "15 minutos y 30 días"],
  ["Necesarias", "pruebatelo_consent", "Recordar tu elección sobre cookies.", "1 año"],
  ["Necesarias", "Almacenamiento del navegador (pruebatelo.avatars, pruebatelo.outfit)", "Guardar tu avatar y las prendas del probador en este dispositivo.", "Hasta que lo borres"],
  ["Analítica (con permiso)", "pruebatelo.vid, pruebatelo.sid", "Contar visitantes y visitas sin repetirlos. Son números al azar, no tu nombre ni tu correo.", "Visitante: hasta que lo borres; visita: hasta cerrar el navegador"],
  ["Analítica (con permiso)", "_ga, _ga_*", "Google Analytics: páginas visitadas, de dónde llegas y tipo de dispositivo.", "Hasta 14 meses"],
  ["Analítica (con permiso)", "_clck, _clsk", "Microsoft Clarity: mapas de calor y grabaciones anónimas de navegación (los campos de texto se ocultan).", "Hasta 1 año"],
] as const;

export default function Page() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 leading-relaxed">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Política de cookies</h1>
      <p className="mt-4 text-muted">
        Las cookies son pequeños archivos que el sitio guarda en tu navegador. En {SITE.name} usamos solo las necesarias
        para que la tienda funcione y, si nos das permiso, cookies de analítica para entender cómo se usa la tienda y
        mejorarla. No usamos cookies de publicidad.
      </p>

      <h2 className="mt-10 text-xl font-bold">Qué guardamos</h2>
      <div className="mt-4 overflow-x-auto rounded-2xl ring-1 ring-line">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-surface text-xs text-muted">
            <tr><th className="p-3">Tipo</th><th className="p-3">Nombre</th><th className="p-3">Para qué</th><th className="p-3">Duración</th></tr>
          </thead>
          <tbody>
            {ROWS.map(([type, name, purpose, time]) => (
              <tr key={name} className="border-t border-line align-top">
                <td className="p-3 font-semibold">{type}</td>
                <td className="p-3 font-mono text-xs">{name}</td>
                <td className="p-3">{purpose}</td>
                <td className="p-3 text-muted">{time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 text-xl font-bold">Analítica propia</h2>
      <p className="mt-3 text-muted">
        También registramos en nuestros servidores qué páginas y productos se ven, qué se busca y qué prendas se prueban
        en el probador. Si no aceptas las cookies de analítica, esos registros no llevan ningún identificador: solo
        sirven para contar. Si las aceptas, se asocian a un número al azar de visitante y, si iniciaste sesión, a tu
        cuenta. Los guardamos como máximo 13 meses. La foto de tu rostro nunca se usa para analítica.
      </p>

      <h2 className="mt-10 text-xl font-bold">Transferencia de datos</h2>
      <p className="mt-3 text-muted">
        Google Analytics (Google LLC) y Microsoft Clarity (Microsoft Corporation) procesan los datos en servidores fuera
        del Perú, principalmente en Estados Unidos. Solo se activan si aceptas las cookies de analítica, conforme a la
        Ley 29733 de Protección de Datos Personales y su reglamento.
      </p>

      <h2 className="mt-10 text-xl font-bold">Cómo cambiar tu elección</h2>
      <p className="mt-3 text-muted">
        Puedes aceptar o rechazar las cookies de analítica cuando quieras desde{" "}
        <span className="font-semibold text-ink"><CookieSettingsLink /></span>, también disponible en el pie de página.
        Si las rechazas, borramos los identificadores de analítica de tu navegador. Para ejercer tus derechos de acceso,
        rectificación, cancelación u oposición escríbenos a {SITE.supportEmail}.
      </p>
    </article>
  );
}
