import { AuthCard } from "@/components/auth/form-ui";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Recuperar contraseña" };

export default function Page() {
  return (
    <AuthCard title="Recupera tu contraseña" intro="Te enviaremos un enlace para crear una nueva.">
      <ForgotForm />
    </AuthCard>
  );
}
