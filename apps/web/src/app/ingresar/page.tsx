import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/form-ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar" };

export default function Page() {
  return (
    <AuthCard title="Ingresa a tu cuenta" intro="Para ver tus pedidos, tu avatar y comprar más rápido.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
