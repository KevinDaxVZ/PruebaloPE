import { Suspense } from "react";
import { Probador } from "./probador";

export const metadata = {
  title: "Probador virtual",
  description: "Crea tu avatar con tus medidas y tu rostro, y pruébate la ropa antes de comprar.",
};

export default function Page() {
  return (
    <Suspense>
      <Probador />
    </Suspense>
  );
}
