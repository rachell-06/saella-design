import { Suspense } from "react";
import type { Metadata } from "next";
import { CreateScreen } from "../_components/create-screen";

export const metadata: Metadata = { title: "New video · Saella" };

// Pick a template, describe the clip, see the cost, create. Reads ?draft= and ?from=, so it renders in Suspense.
export default function NewVideoPage() {
  return (
    <Suspense>
      <CreateScreen />
    </Suspense>
  );
}
