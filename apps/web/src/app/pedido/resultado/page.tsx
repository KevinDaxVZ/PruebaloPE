import { Suspense } from "react";
import { PaymentResult } from "./result";

export const metadata = { title: "Resultado del pago" };

export default function Page() {
  return (
    <Suspense>
      <PaymentResult />
    </Suspense>
  );
}
