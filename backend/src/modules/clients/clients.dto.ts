export interface ClientProfileDto {
  glowId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  isPublic: boolean;
  shareUrl: string;
  /** Private to the client: read it through the owner-only media endpoint. */
  avatar: { mediaId: string; accessUrl: string } | null;
  /** Slugs of the worlds the client follows, in world order. */
  worlds: string[];
  /**
   * Haircut and service history is derived from completed appointments, which
   * arrive with the booking module. Private to the client, always.
   */
  history: {
    available: boolean;
    items: Awaited<ReturnType<typeof clientHistory>>["items"];
  };
}

/** Public allowlist. Nothing else is ever added to a public Client response. */
export interface PublicClientProfileDto {
  type: "CLIENT";
  glowId: string;
  displayName: string;
  bio: string | null;
  city: string | null;
  shareUrl: string;
}
import type { clientHistory } from "@/modules/bookings/bookings.service";
