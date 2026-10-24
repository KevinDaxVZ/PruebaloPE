import { Suspense } from "react";
import { AuthCard } from "@/components/auth/form-ui";
import { Verify } from "./verify";

export const metadata = { title: "Confirmar correo" };

export default function Page() {
  return (
    <AuthCard title="Confirmar correo">
      <Suspense>
        <Verify />
      </Suspense>
    </AuthCard>
  );
}
