import { Suspense } from "react";

import { PreviewPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Preview your page | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <PreviewPage />
    </Suspense>
  );
}
