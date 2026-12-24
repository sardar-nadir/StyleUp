import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BOOKING_ID } from "@/components/booking/booking-api";
import { AppointmentPage } from "@/components/studio/studio-pages";

export const metadata = {
  title: "Appointment | StyleUp",
  robots: { index: false },
};

export default async function Page(
  props: PageProps<"/studio/appointments/[bookingId]">,
) {
  const { bookingId } = await props.params;
  if (!BOOKING_ID.test(bookingId)) notFound();
  return (
    <Suspense>
      <AppointmentPage bookingId={bookingId.toLowerCase()} />
    </Suspense>
  );
}
