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

export type Sort = "relevance" | "distance" | "price" | "-price";

/** A price band in whole units of the chosen currency. */
export const PRICE_BANDS = [
  { value: "under-50", label: "Under 50", min: undefined, max: 50 },
  { value: "50-100", label: "50 to 100", min: 50, max: 100 },
  { value: "100-200", label: "100 to 200", min: 100, max: 200 },
  { value: "200-up", label: "200 and up", min: 200, max: undefined },
] as const;
export type PriceBand = (typeof PRICE_BANDS)[number]["value"];

export const RADII = [5, 10, 25, 50, 100] as const;

/** Everything a search can ask for. Coordinates stay in memory, never in the URL. */
export type Filters = {
  q: string;
  world: string;
  city: string;
  near: boolean;
  radiusKm: number;
  price: PriceBand | "";
  currency: string;
  open: boolean;
  sort: Sort;
};

export const DEFAULT_FILTERS: Filters = {
  q: "",
  world: "",
  city: "",
  near: false,
  radiusKm: 25,
  price: "",
  currency: "USD",
  open: false,
  sort: "relevance",
};

const SORTS: Sort[] = ["relevance", "distance", "price", "-price"];

/** Reads filters from the page URL, ignoring anything unexpected. */
export function filtersFromParams(params: URLSearchParams): Filters {
  const radius = Number(params.get("radius"));
  const price = params.get("price");
  const sort = params.get("sort") as Sort | null;
  const currency = params.get("currency")?.toUpperCase();
  return {
    q: (params.get("q") ?? "").slice(0, 100),
    world: /^[a-z][a-z0-9-]{1,30}$/.test(params.get("world") ?? "")
      ? params.get("world")!
      : "",
    city: (params.get("city") ?? "").slice(0, 100),
    near: params.get("near") === "1",
    radiusKm: (RADII as readonly number[]).includes(radius) ? radius : 25,
    price: PRICE_BANDS.some((band) => band.value === price)
      ? (price as PriceBand)
      : "",
    currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : "USD",
    open: params.get("open") === "1",
    sort: sort && SORTS.includes(sort) ? sort : "relevance",
  };
}

/** The page URL for these filters: only what differs from the defaults. */
export function filtersToParams(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.world) params.set("world", filters.world);
  if (filters.city) params.set("city", filters.city);
  if (filters.near) params.set("near", "1");
  if (filters.near && filters.radiusKm !== 25)
    params.set("radius", String(filters.radiusKm));
  if (filters.price) params.set("price", filters.price);
  if (
    filters.price ||
    filters.sort.endsWith("price") ||
    filters.currency !== DEFAULT_FILTERS.currency
  )
    params.set("currency", filters.currency);
  if (filters.open) params.set("open", "1");
  if (filters.sort !== "relevance") params.set("sort", filters.sort);
  return params;
}

/** Decimal places a currency uses, for converting whole units to minor units. */
function digits(currency: string) {
  try {
    return (
      new Intl.NumberFormat("en", {
        style: "currency",
        currency,
      }).resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

/** Search text the API accepts: empty, or at least three characters. */
export const searchable = (text: string) => {
  const trimmed = text.trim();
  return trimmed.length >= 3 ? trimmed : "";
};

export type Point = { latitude: number; longitude: number };

/** The discovery API query for these filters. */
export function discoveryQuery(
  filters: Filters,
  point: Point | null,
  cursor?: string,
) {
  const params = new URLSearchParams({ limit: "12" });
  const q = searchable(filters.q);
  if (q) params.set("q", q);
  if (filters.world) params.set("world", filters.world);
  if (filters.city.trim()) params.set("city", filters.city.trim());
  const nearby = filters.near && point;
  if (nearby) {
    params.set("latitude", point.latitude.toFixed(5));
    params.set("longitude", point.longitude.toFixed(5));
    params.set("radiusKm", String(filters.radiusKm));
  }
  const band = PRICE_BANDS.find(({ value }) => value === filters.price);
  const priced = Boolean(band) || filters.sort.endsWith("price");
  if (band) {
    const scale = 10 ** digits(filters.currency);
    if (band.min !== undefined)
      params.set("minPriceMinor", String(band.min * scale));
    if (band.max !== undefined)
      params.set("maxPriceMinor", String(band.max * scale - 1));
  }
  if (priced) params.set("currency", filters.currency);
  if (filters.open) params.set("bookingReady", "true");
  // Nearest needs a centre; without one the API would reject the request.
  const sort =
    filters.sort === "distance" && !nearby ? "relevance" : filters.sort;
  if (sort !== "relevance") params.set("sort", sort);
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
  return [
    filters.near || filters.city.trim(),
    filters.price,
    filters.open,
    filters.sort !== "relevance",
  ].filter(Boolean).length;
}

/** "From $65": the lowest price shown, in the first currency listed. */
export function startingPrice(services: DiscoveryService[]) {
  const currency = services[0]?.currency;
  if (!currency) return null;
  const prices = services
    .filter((service) => service.currency === currency)
    .map(({ priceMinor }) => priceMinor);
  return { priceMinor: Math.min(...prices), currency };
}

export function formatDistance(km: number) {
  return km < 1
    ? `${Math.max(100, Math.round((km * 1000) / 100) * 100)} m away`
    : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}
