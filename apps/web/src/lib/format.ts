const soles = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });

export const formatPrice = (value: string | number) => soles.format(Number(value));
