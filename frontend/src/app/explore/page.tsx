import { Suspense } from "react";

import { Explore } from "@/components/explore/explore";

export const metadata = {
  title: "Explore | StyleUp",
  description:
    "Find beauty professionals by name, GlowID or service, near you or in your city.",
};

export default function ExplorePage() {
  return (
    <Suspense>
      <Explore />
    </Suspense>
  );
}
