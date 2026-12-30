import { Credentials } from "@/components/auth/auth-forms";
import { isBookingPath, isReturnPath } from "@/lib/return-path";

export const metadata = { title: "Sign in | StyleUp" };

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { role, reset, continue: next, booking } = await searchParams;
  return (
    <Credentials
      mode="login"
      role={role === "professional" ? "PROFESSIONAL" : "CLIENT"}
      reset={reset === "1"}
      bookingReturn={
        isReturnPath(booking) && isBookingPath(booking) ? booking : undefined
      }
      continueTo={
        next === "onboarding" || next === "account" || next === "bookings"
          ? next
          : undefined
      }
    />
  );
}
