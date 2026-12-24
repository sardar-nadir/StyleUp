import { Suspense } from "react";

import { LooksPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Your Looks | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <LooksPage />
    </Suspense>
  );
}
