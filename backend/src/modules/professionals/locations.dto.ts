/** Owner view. No professional id; ownership is implied by the session. */
export interface LocationDto {
  id: string;
  label: string;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string;
  region: string | null;
  postalCode: string | null;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
  isAddressPublic: boolean;
  isPrimary: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Public allowlist for an active location. Street address, postal code and
 * coordinates appear only when the owner set `isAddressPublic`; otherwise only
 * the city level is visible.
 */
export interface PublicLocationDto {
  id: string;
  label: string;
  city: string;
  region: string | null;
  countryCode: string;
  isPrimary: boolean;
  addressLine1?: string | null;
  addressLine2?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ProfessionalWorldDto {
  id: string;
  slug: string;
  name: string;
  capabilities: { booking: boolean; content: boolean };
  joinedAt: string;
}

export interface PublicProfessionalWorldDto {
  slug: string;
  name: string;
  bookingEnabled: boolean;
}
