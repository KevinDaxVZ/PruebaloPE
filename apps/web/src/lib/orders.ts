// Tipos y textos de pedidos (espejo de app/schemas/order.py)

export type OrderStatus = "pending_payment" | "paid" | "cancelled" | "expired";
export type PackageStatus = "paid" | "preparing" | "shipped" | "delivered" | "cancelled";
export type Carrier = "shalom" | "olva" | "own" | "other";

export type Address = {
  name: string;
  dni: string;
  phone: string;
  department: string;
  province: string;
  district: string;
  address: string;
  reference: string;
};

export type OrderItem = {
  product_slug: string;
  product_name: string;
  size: string;
  color_name: string;
  image_url: string | null;
  unit_price: string;
  quantity: number;
};

export type OrderEvent = { status: PackageStatus; note: string | null; created_at: string };

export type Package = {
  id: number;
  partner_name: string;
  status: PackageStatus | null;
  subtotal: string;
  shipping: string;
  carrier: Carrier | null;
  tracking_code: string | null;
  items: OrderItem[];
  events: OrderEvent[];
};

export type Order = {
  code: string;
  status: OrderStatus;
  created_at: string;
  expires_at: string;
  paid_at: string | null;
  payment_status: string | null;
  payment_url: string | null;
  subtotal: string;
  shipping: string;
  total: string;
  zone: "lima" | "province";
  ship_name: string;
  ship_phone: string;
  department: string;
  province: string;
  district: string;
  address: string;
  reference: string;
  packages: Package[];
};

export type OrderSummary = {
  code: string;
  status: OrderStatus;
  created_at: string;
  total: string;
  items: number;
  image_url: string | null;
  package_statuses: (PackageStatus | null)[];
};

export type PartnerPackage = Package & {
  order_code: string;
  order_status: OrderStatus;
  created_at: string;
  commission: string;
  ship_name: string;
  ship_phone: string;
  ship_dni: string;
  zone: "lima" | "province";
  department: string;
  province: string;
  district: string;
  address: string;
  reference: string;
};

export type AdminOrder = Order & { customer_email: string; commission: string };

export type ShippingRates = { lima: string; province: string; free_lima_from: string | null; departments: string[] };

export const PACKAGE_LABEL: Record<PackageStatus, string> = {
  paid: "Pago recibido",
  preparing: "En preparación",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

export const CARRIER_LABEL: Record<Carrier, string> = {
  shalom: "Shalom",
  olva: "Olva Courier",
  own: "Reparto de la tienda",
  other: "Otro courier",
};

/** Etiqueta corta del pedido: si ya se pagó, el estado del paquete más atrasado. */
export function orderLabel(status: OrderStatus, packages: (PackageStatus | null)[]): string {
  if (status === "pending_payment") return "Pendiente de pago";
  if (status === "expired") return "Venció sin pagarse";
  if (status === "cancelled") return "Cancelado";
  const order: PackageStatus[] = ["paid", "preparing", "shipped", "delivered"];
  const slowest = packages
    .filter((s): s is PackageStatus => !!s && s !== "cancelled")
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
  return slowest ? PACKAGE_LABEL[slowest] : PACKAGE_LABEL.paid;
}

/** Misma regla que la API: Lima Metropolitana y Callao. */
export function isLimaZone(department: string, province: string): boolean {
  const n = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  return ["lima", "callao"].includes(n(department)) && ["lima", "callao"].includes(n(province));
}

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("es-PE", { weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("es-PE", { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
