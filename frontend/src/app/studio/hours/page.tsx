import { Suspense } from "react";

import { HoursPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Your week | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <HoursPage />
    </Suspense>
  );
}
