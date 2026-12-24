import { Suspense } from "react";

import { LocationsPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Locations | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <LocationsPage />
    </Suspense>
  );
}
