import { Suspense } from "react";

import { PublicPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Public profile | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <PublicPage />
    </Suspense>
  );
}
