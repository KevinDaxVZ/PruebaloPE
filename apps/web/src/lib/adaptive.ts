// Moda adaptable: mismas claves que ADAPTIVE_FEATURES en la API (app/models/product.py), en el mismo orden.
export const ADAPTIVE: Record<string, { label: string; hint: string }> = {
  magnetic: { label: "Cierre magnético", hint: "Se abre y cierra sin abotonar." },
  velcro: { label: "Cierre con velcro", hint: "Se ajusta sin cordones ni hebillas." },
  no_buttons: { label: "Sin botones", hint: "Nada que abrochar." },
  side_opening: { label: "Apertura lateral", hint: "Se pone sin pasarla por los pies o la cabeza." },
  one_hand: { label: "Se pone con una mano", hint: "Pensada para vestirse con una sola mano." },
  elastic_waist: { label: "Cintura elástica", hint: "Sin cierre ni botón en la cintura." },
  seated_cut: { label: "Corte para estar sentado", hint: "Más alto atrás y más corto adelante: no se baja al sentarte." },
  no_back_pockets: { label: "Sin bolsillos traseros", hint: "Nada que presione al pasar horas sentado." },
  flat_seams: { label: "Costuras planas", hint: "Sin roces en la piel." },
  wide_opening: { label: "Abertura amplia", hint: "El pie entra fácil, también con férula u ortesis." },
};

export const adaptiveLabel = (key: string) => ADAPTIVE[key]?.label ?? key;
