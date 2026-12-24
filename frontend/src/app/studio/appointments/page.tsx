import { Suspense } from "react";

import { AppointmentsPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Appointments | StyleUp",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense>
      <AppointmentsPage />
    </Suspense>
  );
}
