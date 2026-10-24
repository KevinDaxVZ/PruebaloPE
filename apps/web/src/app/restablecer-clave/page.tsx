import { Suspense } from "react";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Nueva contraseña" };

export default function Page() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
