import { Suspense } from "react";

import { BookingDetailPage } from "@/components/booking/booking-detail";

export const metadata = { title: "Booking | StyleUp" };

export default async function BookingPage(
  props: PageProps<"/bookings/[bookingId]">,
) {
  const { bookingId } = await props.params;
  return (
    <Suspense>
      <BookingDetailPage bookingId={bookingId} />
    </Suspense>
  );
}
