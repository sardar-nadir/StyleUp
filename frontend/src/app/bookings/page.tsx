import { Suspense } from "react";

import { MyBookings } from "@/components/booking/my-bookings";

export const metadata = { title: "Bookings | StyleUp" };

export default function BookingsPage() {
  return (
    <Suspense>
      <MyBookings />
    </Suspense>
  );
}
