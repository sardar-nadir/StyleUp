import { Suspense } from "react";

import { BookingFlow } from "@/components/booking/booking-flow";

export const metadata = { title: "Book an appointment | StyleUp" };

export default async function BookPage(props: PageProps<"/book/[identifier]">) {
  const { identifier } = await props.params;
  return (
    <Suspense>
      <BookingFlow identifier={identifier} />
    </Suspense>
  );
}
