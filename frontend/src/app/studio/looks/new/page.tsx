import { Suspense } from "react";

import { NewLookPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "New Look | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <NewLookPage />
    </Suspense>
  );
}
