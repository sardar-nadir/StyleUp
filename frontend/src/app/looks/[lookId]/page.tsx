import { Suspense } from "react";

import { LookDetail } from "@/components/glowfeed/look-detail";

export const metadata = { title: "Look | GlowFeed" };

export default async function LookPage(props: PageProps<"/looks/[lookId]">) {
  const { lookId } = await props.params;
  return (
    <Suspense>
      <LookDetail publicId={lookId} />
    </Suspense>
  );
}
