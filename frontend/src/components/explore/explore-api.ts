import { request } from "@/lib/styleup-api";

/** One card from `GET /api/v1/discovery/professionals` (public, allowlisted). */
export type DiscoveryService = {
  id: string;
  name: string;
  world: { slug: string; name: string };
  priceMinor: number;
  currency: string;
  durationMinutes: number;
  booking: { eligible: boolean; nextAvailableAt: string | null };
};

export type DiscoveryProfessional = {
  glowId: string;
  slug: string;
  displayName: string;
  businessName: string | null;
  profileImage: { accessUrl: string } | null;
  worlds: {
    slug: string;
    name: string;
    bookingEnabled: boolean;
    contentEnabled: boolean;
  }[];
  locations: {
    id: string;
    city: string;
    region: string | null;
    countryCode: string;
    isPrimary: boolean;
    distanceKm: number | null;
  }[];
  services: DiscoveryService[];
  portfolio: {
    latest: {
      publicId: string;
      title: string;
      cover: { accessUrl: string; width: number | null; height: number | null };
    } | null;
  };
  booking: { ready: boolean; nextAvailableAt: string | null };
  distanceKm: number | null;
};

export type Sort = "relevance" | "price" | "-price";

/** Explore covers the Hair pilot: Brooklyn professionals, priced in dollars. */
export const CITY = "Brooklyn";
export const CURRENCY = "USD";

/** A price band in whole dollars. */
export const PRICE_BANDS = [
  { value: "under-50", label: "Under $50", min: undefined, max: 50 },
  { value: "50-100", label: "$50 to $100", min: 50, max: 100 },
  { value: "100-200", label: "$100 to $200", min: 100, max: 200 },
  { value: "200-up", label: "$200 and up", min: 200, max: undefined },
] as const;
export type PriceBand = (typeof PRICE_BANDS)[number]["value"];

/** Everything a search can ask for. */
export type Filters = {
  q: string;
  world: string;
  price: PriceBand | "";
  open: boolean;
  sort: Sort;
};

export const DEFAULT_FILTERS: Filters = {
  q: "",
  world: "",
  price: "",
  open: false,
  sort: "relevance",
};

const SORTS: Sort[] = ["relevance", "price", "-price"];

/** Reads filters from the page URL, ignoring anything unexpected. */
export function filtersFromParams(params: URLSearchParams): Filters {
  const price = params.get("price");
  const sort = params.get("sort") as Sort | null;
  return {
    q: (params.get("q") ?? "").slice(0, 100),
    world: /^[a-z][a-z0-9-]{1,30}$/.test(params.get("world") ?? "")
      ? params.get("world")!
      : "",
    price: PRICE_BANDS.some((band) => band.value === price)
      ? (price as PriceBand)
      : "",
    open: params.get("open") === "1",
    sort: sort && SORTS.includes(sort) ? sort : "relevance",
  };
}

/** The page URL for these filters: only what differs from the defaults. */
export function filtersToParams(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.world) params.set("world", filters.world);
  if (filters.price) params.set("price", filters.price);
  if (filters.open) params.set("open", "1");
  if (filters.sort !== "relevance") params.set("sort", filters.sort);
  return params;
}

/** Search text the API accepts: empty, or at least three characters. */
export const searchable = (text: string) => {
  const trimmed = text.trim();
  return trimmed.length >= 3 ? trimmed : "";
};

/** The discovery API query for these filters. */
export function discoveryQuery(filters: Filters, cursor?: string) {
  const params = new URLSearchParams({ limit: "12", city: CITY });
  const q = searchable(filters.q);
  if (q) params.set("q", q);
  if (filters.world) params.set("world", filters.world);
  const band = PRICE_BANDS.find(({ value }) => value === filters.price);
  if (band) {
    // Dollars to cents; a band's top is exclusive so bands don't overlap.
    if (band.min !== undefined)
      params.set("minPriceMinor", String(band.min * 100));
    if (band.max !== undefined)
      params.set("maxPriceMinor", String(band.max * 100 - 1));
  }
  // Only price filters and price order need a currency; sending one always
  // would hide professionals who haven't priced their services yet.
  if (band || filters.sort !== "relevance") params.set("currency", CURRENCY);
  if (filters.open) params.set("bookingReady", "true");
  if (filters.sort !== "relevance") params.set("sort", filters.sort);
  if (cursor) params.set("cursor", cursor);
  return params;
}

export function searchProfessionals(
  params: URLSearchParams,
  signal: AbortSignal,
) {
  return request<{
    data: DiscoveryProfessional[];
    meta: { limit: number; nextCursor: string | null };
  }>(`/api/v1/discovery/professionals?${params}`, { signal });
}

/** How many filters beyond search and World are on, for the Filters button. */
export function activeFilterCount(filters: Filters) {
  return [filters.price, filters.open, filters.sort !== "relevance"].filter(
    Boolean,
  ).length;
}

/** "From $65": the lowest dollar price among the services shown. */
export function startingPrice(services: DiscoveryService[]) {
  const prices = services
    .filter((service) => service.currency === CURRENCY)
    .map(({ priceMinor }) => priceMinor);
  return prices.length
    ? { priceMinor: Math.min(...prices), currency: CURRENCY }
    : null;
}
