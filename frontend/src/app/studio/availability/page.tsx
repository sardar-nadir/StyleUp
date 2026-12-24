import { Suspense } from "react";

import { AvailabilityPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Availability | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <AvailabilityPage />
    </Suspense>
  );
}
