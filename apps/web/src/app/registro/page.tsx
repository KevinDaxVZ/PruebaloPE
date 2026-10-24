import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/form-ui";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function Page() {
  return (
    <AuthCard title="Crea tu cuenta" intro="Guarda tu avatar, tu carrito y sigue tus pedidos.">
      <RegisterForm />
    </AuthCard>
  );
}
