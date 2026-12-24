import { Suspense } from "react";

import { MyBookings } from "@/components/booking/my-bookings";

export const metadata = { title: "Your bookings | StyleUp" };

export default function BookingsPage() {
  return (
    <Suspense>
      <MyBookings />
    </Suspense>
  );
}
