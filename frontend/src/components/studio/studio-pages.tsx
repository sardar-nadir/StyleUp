"use client";

import { StudioAvailability } from "./studio-availability";
import { StudioDetails } from "./studio-details";
import { StudioHours } from "./studio-hours";
import { StudioLocations } from "./studio-locations";
import { LookEditor, StudioLooks } from "./studio-looks";
import { ServiceEditor, StudioServices } from "./studio-services";
import { StudioGate } from "./studio-shell";
import { StudioAppointment, StudioAppointments } from "./studio-appointments";
import { StudioPreview } from "./studio-preview";
import { StudioPublic, StudioShare } from "./studio-share";

/** Each studio route, shown to its signed-in professional owner only. */
const gate = (screen: () => React.ReactNode) =>
  function StudioRoute() {
    return <StudioGate>{screen}</StudioGate>;
  };

export const DetailsPage = gate(() => <StudioDetails />);
export const LocationsPage = gate(() => <StudioLocations />);
export const LooksPage = gate(() => <StudioLooks />);
export const NewLookPage = gate(() => <LookEditor lookId={null} />);
export const ServicesPage = gate(() => <StudioServices />);
export const NewServicePage = gate(() => <ServiceEditor serviceId={null} />);
export const HoursPage = gate(() => <StudioHours />);
export const AvailabilityPage = gate(() => <StudioAvailability />);
export const SharePage = gate(() => <StudioShare />);
export const PublicPage = gate(() => <StudioPublic />);
export const AppointmentsPage = gate(() => <StudioAppointments />);
export const PreviewPage = gate(() => <StudioPreview />);

export function AppointmentPage({ bookingId }: { bookingId: string }) {
  return (
    <StudioGate>{() => <StudioAppointment bookingId={bookingId} />}</StudioGate>
  );
}

export function EditLookPage({ lookId }: { lookId: string }) {
  return <StudioGate>{() => <LookEditor lookId={lookId} />}</StudioGate>;
}

export function EditServicePage({ serviceId }: { serviceId: string }) {
  return (
    <StudioGate>{() => <ServiceEditor serviceId={serviceId} />}</StudioGate>
  );
}
