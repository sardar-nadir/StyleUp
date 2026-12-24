import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LOOK_UUID } from "@/components/studio/studio-api";
import { EditServicePage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Edit service | StyleUp",
  robots: { index: false },
};

export default async function Page(
  props: PageProps<"/studio/services/[serviceId]">,
) {
  const { serviceId } = await props.params;
  if (!LOOK_UUID.test(serviceId)) notFound();
  return (
    <Suspense>
      <EditServicePage serviceId={serviceId.toLowerCase()} />
    </Suspense>
  );
}
