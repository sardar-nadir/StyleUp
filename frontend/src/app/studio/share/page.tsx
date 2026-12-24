import { Suspense } from "react";

import { SharePage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Share your work | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <SharePage />
    </Suspense>
  );
}
