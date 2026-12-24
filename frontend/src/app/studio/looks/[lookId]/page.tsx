import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LOOK_UUID } from "@/components/studio/studio-api";
import { EditLookPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Edit Look | StyleUp",
  robots: { index: false },
};

export default async function Page(props: PageProps<"/studio/looks/[lookId]">) {
  const { lookId } = await props.params;
  if (!LOOK_UUID.test(lookId)) notFound();
  return (
    <Suspense>
      <EditLookPage lookId={lookId.toLowerCase()} />
    </Suspense>
  );
}
