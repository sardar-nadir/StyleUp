import { Suspense } from "react";

import { DetailsPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Studio details | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <DetailsPage />
    </Suspense>
  );
}
