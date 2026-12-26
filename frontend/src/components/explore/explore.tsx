"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ClientTabs } from "@/components/booking/booking-shared";
import { GlowFeedHeader } from "@/components/glowfeed/glowfeed-header";
import feedStyles from "@/components/glowfeed/glowfeed.module.css";
import { useWorldWaitlist } from "@/components/glowfeed/world-waitlist";
import { WORLDS } from "@/components/landing/content";
import { errorMessage } from "@/lib/styleup-api";

import { CardSkeletons, ProfessionalCard } from "./explore-card";
import {
  activeFilterCount,
  DEFAULT_FILTERS,
  discoveryQuery,
  filtersFromParams,
  filtersToParams,
  PRICE_BANDS,
  RADII,
  searchable,
  searchProfessionals,
  type DiscoveryProfessional,
  type Filters,
  type Point,
  type Sort,
} from "./explore-api";
import styles from "./explore.module.css";

type Results = {
  key: string;
  items: DiscoveryProfessional[];
  cursor: string | null;
  status: "idle" | "more" | "error";
  error: string;
};

type Geo = "idle" | "locating" | "ready" | "denied" | "unavailable";

const SORT_LABELS: Record<Sort, string> = {
  relevance: "Best match",
  distance: "Nearest",
  price: "Price: low to high",
  "-price": "Price: high to low",
};

/** Currencies offered for price filters: common ones plus any on screen. */
const CURRENCIES = ["USD", "GBP", "EUR", "CAD", "AUD"];

/** The browser's location, asked for only when someone chooses Near me. */
function useLocation(wanted: boolean) {
  const [point, setPoint] = useState<Point | null>(null);
  const [geo, setGeo] = useState<Geo>("idle");

  const ask = useCallback(() => {
    if (!("geolocation" in navigator)) {
      void Promise.resolve().then(() => setGeo("unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPoint({ latitude: coords.latitude, longitude: coords.longitude });
        setGeo("ready");
      },
      (error) =>
        setGeo(
          error.code === error.PERMISSION_DENIED ? "denied" : "unavailable",
        ),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }, []);

  const locate = useCallback(() => {
    setGeo("locating");
    ask();
  }, [ask]);

  useEffect(() => {
    // A shared link or reload with Near me on asks again; the browser
    // remembers the person's answer.
    if (wanted && geo === "idle") ask();
  }, [ask, geo, wanted]);

  // Asking has started as soon as Near me is on, before the browser answers.
  return { point, geo: wanted && geo === "idle" ? "locating" : geo, locate };
}

/** Results for the current query, with "show more" pages appended. */
function useResults(query: URLSearchParams | null) {
  const key = query?.toString() ?? "";
  const [attempt, setAttempt] = useState(0);
  /** Names one request: the query and how many times it was retried. */
  const request = `${attempt}:${key}`;
  const [results, setResults] = useState<Results>({
    key: "",
    items: [],
    cursor: null,
    status: "idle",
    error: "",
  });
  const controller = useRef<AbortController>(null);

  useEffect(() => {
    if (query === null) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    searchProfessionals(new URLSearchParams(key), current.signal).then(
      ({ data, meta }) =>
        setResults({
          key: request,
          items: data,
          cursor: meta.nextCursor,
          status: "idle",
          error: "",
        }),
      (cause) => {
        if (current.signal.aborted) return;
        setResults({
          key: request,
          items: [],
          cursor: null,
          status: "error",
          error: errorMessage(cause, "We couldn’t load professionals."),
        });
      },
    );
    return () => current.abort();
    // `query` is rebuilt each render; `request` names what it asks for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  function more() {
    if (!results.cursor || results.status !== "idle") return;
    const params = new URLSearchParams(key);
    params.set("cursor", results.cursor);
    const current = new AbortController();
    controller.current = current;
    setResults((now) => ({ ...now, status: "more", error: "" }));
    searchProfessionals(params, current.signal).then(
      ({ data, meta }) =>
        setResults((now) =>
          now.key !== request
            ? now
            : {
                ...now,
                items: [
                  ...now.items,
                  ...data.filter(
                    (pro) =>
                      !now.items.some((seen) => seen.glowId === pro.glowId),
                  ),
                ],
                cursor: meta.nextCursor,
                status: "idle",
              },
        ),
      (cause) => {
        if (current.signal.aborted) return;
        setResults((now) => ({
          ...now,
          status: "error",
          error: errorMessage(cause, "We couldn’t load more professionals."),
        }));
      },
    );
  }

  return {
    ...results,
    /** True until the answer for this exact query arrives. */
    loading: query !== null && results.key !== request,
    more,
    retry: () => setAttempt((n) => n + 1),
  };
}

function Chip({
  pressed,
  onClick,
  children,
  disabled,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={styles.chip}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Location, price, booking and order. Shown as a sidebar or in a sheet. */
function FilterControls({
  filters,
  update,
  geo,
  locate,
  currencies,
}: {
  filters: Filters;
  update: (next: Partial<Filters>) => void;
  geo: Geo;
  locate: () => void;
  currencies: string[];
}) {
  const id = useId();
  const [city, setCity] = useState(filters.city);
  const place = filters.near ? "near" : filters.city ? "city" : "anywhere";
  const [mode, setMode] = useState(place);
  // Follow the URL when it changes elsewhere (the other panel, back button).
  const [seen, setSeen] = useState({ city: filters.city, place });
  if (seen.city !== filters.city || seen.place !== place) {
    setSeen({ city: filters.city, place });
    setCity(filters.city);
    setMode(place);
  }

  return (
    <div className={styles.controls}>
      <fieldset>
        <legend>Location</legend>
        <div className={styles.chips}>
          <Chip
            pressed={mode === "anywhere"}
            onClick={() => {
              setMode("anywhere");
              update({
                near: false,
                city: "",
                sort: filters.sort === "distance" ? "relevance" : filters.sort,
              });
            }}
          >
            Anywhere
          </Chip>
          <Chip
            pressed={mode === "near"}
            onClick={() => {
              setMode("near");
              if (geo !== "ready") locate();
              update({ near: true, city: "", sort: "distance" });
            }}
          >
            Near me
          </Chip>
          <Chip pressed={mode === "city"} onClick={() => setMode("city")}>
            A city
          </Chip>
        </div>
        {mode === "near" && (
          <>
            <p className={styles.geo} role="status">
              {geo === "locating" && "Finding your location…"}
              {geo === "denied" &&
                "Location is off for StyleUp. Allow it in your browser, or search a city."}
              {geo === "unavailable" &&
                "We couldn’t find your location. Try again, or search a city."}
              {geo === "ready" && "Using your location. It isn’t saved."}
            </p>
            {(geo === "denied" || geo === "unavailable") && (
              <button type="button" className={styles.link} onClick={locate}>
                Try again
              </button>
            )}
            <label className={styles.field} htmlFor={`${id}-radius`}>
              <span>Within</span>
              <select
                id={`${id}-radius`}
                value={filters.radiusKm}
                onChange={(event) =>
                  update({ radiusKm: Number(event.currentTarget.value) })
                }
              >
                {RADII.map((km) => (
                  <option key={km} value={km}>
                    {km} km
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {mode === "city" && (
          <form
            className={styles.cityForm}
            onSubmit={(event) => {
              event.preventDefault();
              update({ city: city.trim(), near: false });
            }}
          >
            <label className={styles.field} htmlFor={`${id}-city`}>
              <span>City</span>
              <input
                id={`${id}-city`}
                value={city}
                maxLength={100}
                autoComplete="address-level2"
                placeholder="Brooklyn"
                onChange={(event) => setCity(event.currentTarget.value)}
                onBlur={() =>
                  city.trim() !== filters.city &&
                  update({ city: city.trim(), near: false })
                }
              />
            </label>
            <button type="submit" className={styles.apply}>
              Search
            </button>
          </form>
        )}
      </fieldset>

      <fieldset>
        <legend>Price</legend>
        <div className={styles.chips}>
          <Chip pressed={!filters.price} onClick={() => update({ price: "" })}>
            Any
          </Chip>
          {PRICE_BANDS.map((band) => (
            <Chip
              key={band.value}
              pressed={filters.price === band.value}
              onClick={() => update({ price: band.value })}
            >
              {band.label}
            </Chip>
          ))}
        </div>
        <label className={styles.field} htmlFor={`${id}-currency`}>
          <span>Currency</span>
          <select
            id={`${id}-currency`}
            value={filters.currency}
            onChange={(event) =>
              update({ currency: event.currentTarget.value })
            }
          >
            {currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      </fieldset>

      <fieldset>
        <legend>Booking</legend>
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={filters.open}
          onClick={() => update({ open: !filters.open })}
        >
          <span className={styles.switch} aria-hidden="true" />
          Taking bookings
        </button>
      </fieldset>

      <label
        className={`${styles.field} ${styles.group}`}
        htmlFor={`${id}-sort`}
      >
        <span>Order</span>
        <select
          id={`${id}-sort`}
          value={filters.sort}
          onChange={(event) =>
            update({ sort: event.currentTarget.value as Sort })
          }
        >
          {(Object.keys(SORT_LABELS) as Sort[]).map((sort) => (
            <option
              key={sort}
              value={sort}
              disabled={sort === "distance" && !filters.near}
            >
              {SORT_LABELS[sort]}
              {sort === "distance" && !filters.near ? " (turn on Near me)" : ""}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** The six Worlds as one row; booking is open in Hair, coming to the rest. */
function WorldRail({
  world,
  choose,
}: {
  world: string;
  choose: (slug: string) => void;
}) {
  return (
    <div className={styles.rail} role="group" aria-label="Beauty World">
      <button
        type="button"
        className={styles.worldChip}
        aria-pressed={!world}
        onClick={() => choose("")}
      >
        All Worlds
      </button>
      {WORLDS.map(({ slug, name }) => (
        <button
          key={slug}
          type="button"
          className={styles.worldChip}
          data-world={slug}
          aria-pressed={world === slug}
          onClick={() => choose(world === slug ? "" : slug)}
        >
          <span className={styles.dot} aria-hidden="true" />
          {name}
        </button>
      ))}
    </div>
  );
}

/** Booking opens in Hair first: elsewhere, say so and offer the waitlist. */
function ComingSoon({ slug }: { slug: string }) {
  const world = WORLDS.find((item) => item.slug === slug);
  const { joined, pending, message, error, choose, dialog } =
    useWorldWaitlist();
  if (!world) return null;
  const on = joined.includes(world.slug);
  return (
    <div className={styles.soonBanner} data-world={world.slug}>
      <div>
        <h2>Booking in {world.name} is coming soon</h2>
        <p>
          Join the waitlist to hear when booking opens. Professionals who share{" "}
          {world.name} work show up here.
        </p>
      </div>
      <button
        type="button"
        className={styles.waitlist}
        aria-pressed={on}
        aria-busy={pending === world.slug || undefined}
        onClick={() => void choose(world)}
      >
        {on
          ? `On the ${world.name} waitlist`
          : `Join the ${world.name} waitlist`}
      </button>
      {(message || error) && (
        <p className={styles.soonNote} role={error ? "alert" : "status"}>
          {error || message}
        </p>
      )}
      {dialog}
    </div>
  );
}

/** Explore: find professionals by name, GlowID or service, World and place. */
export function Explore() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = useMemo(
    () => filtersFromParams(new URLSearchParams(params.toString())),
    [params],
  );
  const [draft, setDraft] = useState(filters.q);
  const [sheet, setSheet] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const { point, geo, locate } = useLocation(filters.near);

  // Quick taps can land before the URL catches up: each change builds on
  // the latest one sent. A URL we didn't send (back button) starts afresh.
  const sent = useRef<{ queries: string[]; value: Filters } | null>(null);
  const update = useCallback(
    (next: Partial<Filters>) => {
      const shown = filtersToParams(filters).toString();
      const chain = sent.current;
      // Still waiting: the URL shows one of our earlier changes, not the last.
      const behind =
        !!chain &&
        chain.queries.includes(shown) &&
        chain.queries.at(-1) !== shown;
      const value = { ...(behind ? chain.value : filters), ...next };
      const query = filtersToParams(value).toString();
      sent.current = {
        queries: behind ? [...chain.queries, query] : [shown, query],
        value,
      };
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [filters, pathname, router],
  );

  // Follow the URL's search when it changes elsewhere (back button, clear).
  const [seenQ, setSeenQ] = useState(filters.q);
  if (seenQ !== filters.q) {
    setSeenQ(filters.q);
    setDraft(filters.q);
  }

  // Search as people type, once there is enough to search for.
  useEffect(() => {
    if (draft === filters.q) return;
    const text = draft.trim();
    if (text.length > 0 && text.length < 3) return;
    const timer = setTimeout(() => update({ q: text }), 350);
    return () => clearTimeout(timer);
  }, [draft, filters.q, update]);

  // Near me without a position yet: wait rather than search everywhere.
  const waiting = filters.near && !point;
  const query = waiting ? null : discoveryQuery(filters, point);
  const results = useResults(query);
  const loading = waiting ? geo === "locating" : results.loading;

  useEffect(() => {
    const element = sheetRef.current;
    if (sheet && element && !element.open) element.showModal();
  }, [sheet]);

  const currencies = useMemo(
    () =>
      [
        ...new Set([
          ...CURRENCIES,
          filters.currency,
          ...results.items.flatMap(({ services }) =>
            services.map(({ currency }) => currency),
          ),
        ]),
      ].sort(),
    [filters.currency, results.items],
  );

  const world = WORLDS.find(({ slug }) => slug === filters.world);
  const searchText = searchable(filters.q);
  const filterCount = activeFilterCount(filters);
  const anything = Boolean(searchText || filters.world || filterCount);
  const shortDraft = draft.trim().length > 0 && draft.trim().length < 3;

  const heading = [
    world ? `${world.name} professionals` : "Professionals",
    filters.near && point
      ? `within ${filters.radiusKm} km`
      : filters.city
        ? `in ${filters.city}`
        : "",
  ]
    .filter(Boolean)
    .join(" ");

  const controls = (
    <FilterControls
      filters={filters}
      update={update}
      geo={geo}
      locate={locate}
      currencies={currencies}
    />
  );

  return (
    <div className={feedStyles.page}>
      <GlowFeedHeader />
      <main id="main-content" className={styles.main}>
        <div className={styles.intro}>
          <h1>Explore</h1>
          <p>
            Find beauty professionals by name, GlowID or service, near you or in
            your city.
          </p>
        </div>

        <form
          className={styles.search}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (!shortDraft) update({ q: draft.trim() });
          }}
        >
          <label htmlFor="explore-search" className={styles.hidden}>
            Search professionals
          </label>
          <svg
            className={styles.searchIcon}
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
          <input
            id="explore-search"
            type="search"
            value={draft}
            maxLength={100}
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Name, @GlowID or service"
            aria-describedby="explore-search-hint"
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
          {draft && (
            <button
              type="button"
              className={styles.clear}
              aria-label="Clear search"
              onClick={() => {
                setDraft("");
                update({ q: "" });
              }}
            >
              ×
            </button>
          )}
        </form>
        <p id="explore-search-hint" className={styles.hint}>
          {shortDraft ? "Type at least 3 characters to search." : ""}
        </p>

        <WorldRail
          world={filters.world}
          choose={(slug) => update({ world: slug })}
        />

        <div className={styles.layout}>
          <aside className={styles.sidebar} aria-label="Filters">
            {controls}
            {filterCount > 0 && (
              <button
                type="button"
                className={styles.link}
                onClick={() =>
                  update({
                    ...DEFAULT_FILTERS,
                    q: filters.q,
                    world: filters.world,
                  })
                }
              >
                Clear filters
              </button>
            )}
          </aside>

          <section className={styles.found} aria-labelledby="explore-results">
            <div className={styles.foundHead}>
              <div>
                <h2 id="explore-results">{heading}</h2>
                <p role="status" className={styles.count}>
                  {loading
                    ? waiting
                      ? "Finding your location…"
                      : "Searching…"
                    : results.status === "error" && !results.items.length
                      ? ""
                      : results.items.length === 0
                        ? "No results"
                        : `${results.items.length}${results.cursor ? "+" : ""} ${
                            results.items.length === 1
                              ? "professional"
                              : "professionals"
                          }${searchText ? ` for “${searchText}”` : ""}`}
                </p>
              </div>
              <button
                type="button"
                className={styles.filtersButton}
                aria-haspopup="dialog"
                onClick={() => setSheet(true)}
              >
                Filters
                {filterCount > 0 && (
                  <span className={styles.badge}>{filterCount}</span>
                )}
              </button>
            </div>

            {world && world.slug !== "hair" && <ComingSoon slug={world.slug} />}

            {waiting && (geo === "denied" || geo === "unavailable") ? (
              <div className={styles.empty}>
                <h3>
                  {geo === "denied"
                    ? "Location is off for StyleUp"
                    : "We couldn’t find your location"}
                </h3>
                <p>Search a city instead, or look everywhere.</p>
                <div className={styles.emptyActions}>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={() => update({ near: false, sort: "relevance" })}
                  >
                    Search everywhere
                  </button>
                  <button
                    type="button"
                    className={styles.link}
                    onClick={locate}
                  >
                    Try location again
                  </button>
                </div>
              </div>
            ) : loading ? (
              <CardSkeletons />
            ) : results.status === "error" && !results.items.length ? (
              <div className={styles.error} role="alert">
                <p>{results.error}</p>
                <button
                  type="button"
                  className={styles.outline}
                  onClick={results.retry}
                >
                  Try again
                </button>
              </div>
            ) : results.items.length === 0 ? (
              <div className={styles.empty}>
                {world && !searchText && !filterCount ? (
                  <>
                    <h3>No {world.name} professionals yet</h3>
                    <p>
                      {world.name} professionals will appear here as they join
                      StyleUp. Hair is open for booking now.
                    </p>
                    <div className={styles.emptyActions}>
                      <button
                        type="button"
                        className={styles.primaryButton}
                        onClick={() => update({ world: "hair" })}
                      >
                        Browse Hair
                      </button>
                    </div>
                  </>
                ) : anything ? (
                  <>
                    <h3>No professionals match</h3>
                    <p>
                      {filters.near
                        ? `No one within ${filters.radiusKm} km matches yet. Try a wider area or fewer filters.`
                        : searchText
                          ? `Nobody matches “${searchText}” with these choices. Check the spelling, or try a service like “silk press”.`
                          : "Try fewer filters or another World."}
                    </p>
                    <div className={styles.emptyActions}>
                      <button
                        type="button"
                        className={styles.primaryButton}
                        onClick={() => {
                          setDraft("");
                          update(DEFAULT_FILTERS);
                        }}
                      >
                        Clear search and filters
                      </button>
                      {filters.near && filters.radiusKm < 100 && (
                        <button
                          type="button"
                          className={styles.link}
                          onClick={() => update({ radiusKm: 100 })}
                        >
                          Search within 100 km
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <h3>Professionals are joining StyleUp</h3>
                    <p>
                      Hair opens first, with a pilot planned in Brooklyn. Their
                      profiles will appear here as they publish.
                    </p>
                    <div className={styles.emptyActions}>
                      <Link href="/glowfeed" className={styles.primaryButton}>
                        Browse GlowFeed
                      </Link>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <ul className={styles.results}>
                  {results.items.map((pro, index) => (
                    <ProfessionalCard
                      key={pro.glowId}
                      pro={pro}
                      world={filters.world}
                      eager={index < 2}
                    />
                  ))}
                </ul>
                {results.status === "error" && (
                  <div className={styles.error} role="alert">
                    <p>{results.error}</p>
                    <button
                      type="button"
                      className={styles.outline}
                      onClick={results.more}
                    >
                      Try again
                    </button>
                  </div>
                )}
                {results.cursor && results.status !== "error" && (
                  <button
                    type="button"
                    className={styles.more}
                    aria-busy={results.status === "more" || undefined}
                    onClick={results.more}
                  >
                    {results.status === "more"
                      ? "Loading…"
                      : "Show more professionals"}
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {sheet && (
        <dialog
          ref={sheetRef}
          className={styles.sheet}
          aria-labelledby="explore-sheet-title"
          onClose={() => setSheet(false)}
          onClick={(event) => {
            // A tap on the dimmed backdrop closes the sheet.
            if (event.target === event.currentTarget) sheetRef.current?.close();
          }}
        >
          <div className={styles.sheetHead}>
            <h2 id="explore-sheet-title">Filters</h2>
            <button
              type="button"
              className={styles.close}
              aria-label="Close filters"
              onClick={() => sheetRef.current?.close()}
            >
              ×
            </button>
          </div>
          {controls}
          <div className={styles.sheetFoot}>
            {filterCount > 0 && (
              <button
                type="button"
                className={styles.link}
                onClick={() =>
                  update({
                    ...DEFAULT_FILTERS,
                    q: filters.q,
                    world: filters.world,
                  })
                }
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => sheetRef.current?.close()}
            >
              Show results
            </button>
          </div>
        </dialog>
      )}
      <ClientTabs />
    </div>
  );
}
