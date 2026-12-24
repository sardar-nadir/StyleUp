import { Suspense } from "react";

import { ServicesPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Your menu | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <ServicesPage />
    </Suspense>
  );
}
