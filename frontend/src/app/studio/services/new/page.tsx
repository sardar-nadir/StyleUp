import { Suspense } from "react";

import { NewServicePage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "New service | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <NewServicePage />
    </Suspense>
  );
}
