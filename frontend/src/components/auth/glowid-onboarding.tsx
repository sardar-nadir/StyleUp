"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import {
  accountDestination,
  errorMessage,
  request,
  write,
  type Account,
} from "@/lib/styleup-api";

import {
  Feedback,
  PrimaryButton,
  useAccount,
  useSubmit,
} from "./auth-controls";
import { AuthShell } from "./auth-shell";
import { AdminWaitlist } from "./admin-waitlist";
import styles from "./auth.module.css";

type Location = {
  id: string;
  city: string;
  countryCode: string;
  isPrimary: boolean;
  isActive: boolean;
};

type World = {
  slug: string;
  name: string;
  capabilities: { booking: boolean; content: boolean; waitlist: boolean };
};

type Checklist = {
  steps: { key: string; done: boolean }[];
  booking: { ready: boolean };
};

const REGION_CODES =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW";
const countries = new Intl.DisplayNames(["en"], { type: "region" });
const COUNTRY_OPTIONS = REGION_CODES.split(" ")
  .map((code) => ({ code, label: countries.of(code) ?? code }))
  .sort((first, second) => first.label.localeCompare(second.label, "en"));

const CHECKLIST_LABELS: Record<string, string> = {
  email_verified: "Verify your email",
  profile_basics: "Complete your profile basics",
  world_joined: "Join a Beauty World",
  service_added: "Add a service",
  location_added: "Add a business location",
  working_hours_set: "Set your working hours",
  published: "Publish your profile",
};

async function getPrimaryLocation(signal?: AbortSignal) {
  const { data } = await request<{ data: Location[] }>(
    "/api/v1/professionals/me/locations",
    { signal },
  );
  return (
    data.find((location) => location.isActive && location.isPrimary) ??
    data.find((location) => location.isActive) ??
    null
  );
}

export function ProtectedAccount({
  area,
  children,
}: {
  area: "onboarding" | "account";
  children: (account: Account) => ReactNode;
}) {
  const router = useRouter();
  const state = useAccount();
  const destination = accountDestination(state.account ?? null);
  const ready = state.account && destination === "/account";

  useEffect(() => {
    if (state.account === undefined || ready) return;
    router.replace(
      destination === "/login" ? `/login?continue=${area}` : destination,
    );
  }, [area, destination, ready, router, state.account]);

  if (ready) return children(state.account!);

  return (
    <AuthShell
      title={
        area === "onboarding" ? "Set up your GlowID" : "Your StyleUp account"
      }
    >
      {state.error ? (
        <>
          <Feedback error={state.error} />
          <button
            className={styles.textButton}
            type="button"
            onClick={state.retry}
          >
            Try again
          </button>
        </>
      ) : (
        <p role="status" className={styles.related}>
          Checking your session…
        </p>
      )}
    </AuthShell>
  );
}

export function Onboarding({ account }: { account: Account }) {
  const [step, setStep] = useState(1);
  const professional = account.role === "PROFESSIONAL";

  function goToStep(next: number) {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() =>
      document.getElementById("auth-heading")?.focus({ preventScroll: true }),
    );
  }

  return (
    <AuthShell
      role={professional ? "PROFESSIONAL" : "CLIENT"}
      progress={{ current: step, total: 2 }}
      title={step === 1 ? "Where are you based?" : "Find your Beauty Worlds"}
      description={
        step === 1
          ? professional
            ? "Add the city and country where you offer services. Your street address isn’t needed here."
            : "Add a city to your GlowID. Your profile is private by default."
          : professional
            ? "Add an open World to your professional profile, or join a waitlist for future booking."
            : "Explore all six Worlds and join the waitlists you’re interested in."
      }
    >
      {step === 1 ? (
        <LocationStep professional={professional} onNext={() => goToStep(2)} />
      ) : (
        <WorldStep professional={professional} onBack={() => goToStep(1)} />
      )}
    </AuthShell>
  );
}

function LocationStep({
  professional,
  onNext,
}: {
  professional: boolean;
  onNext: () => void;
}) {
  const task = useSubmit(true);
  const [current, setCurrent] = useState<
    Location | { city: string | null } | null
  >();
  const [coordinates, setCoordinates] = useState<{
    latitude: number;
    longitude: number;
  }>();
  const [locating, setLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState("");
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const load = professional
      ? getPrimaryLocation(controller.signal)
      : request<{ data: { city: string | null } }>(
          "/api/v1/clients/me",
          options,
        ).then(({ data }) => data);
    load.then(
      (value) => {
        if (!controller.signal.aborted) setCurrent(value);
      },
      (cause) => {
        if (!controller.signal.aborted)
          setLoadError(
            errorMessage(cause, "We couldn’t load your saved location."),
          );
      },
    );
    return () => controller.abort();
  }, [attempt, professional]);

  function locate() {
    if (!navigator.geolocation) {
      setLocationStatus(
        "Location access is unavailable. Enter your city and country below.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoordinates({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        setLocationStatus(
          "Coordinates added. Enter your city and country to finish.",
        );
        setLocating(false);
      },
      () => {
        setLocationStatus(
          "We couldn’t access your location. You can enter it manually.",
        );
        setLocating(false);
      },
      { timeout: 10_000, maximumAge: 0 },
    );
  }

  if (loadError) {
    return (
      <div className={styles.form}>
        <Feedback error={loadError} />
        <button
          className={styles.textButton}
          type="button"
          onClick={() => {
            setLoadError("");
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </button>
        <button className={styles.textButton} type="button" onClick={onNext}>
          Skip for now
        </button>
      </div>
    );
  }

  if (current === undefined)
    return (
      <p className={styles.related} role="status">
        Loading your location…
      </p>
    );
  const savedLocation = current && "id" in current ? current : null;

  return (
    <>
      <form
        method="post"
        className={styles.form}
        onSubmit={(event) =>
          task.submit(
            event,
            async (fields) => {
              const city = String(fields.get("city")).trim();
              if (!city) {
                task.setError("Enter your city.");
                return;
              }
              if (professional) {
                const location = {
                  city,
                  countryCode: fields.get("countryCode"),
                  ...coordinates,
                };
                const existing = savedLocation ?? (await getPrimaryLocation());
                if (existing) {
                  await write(
                    `/api/v1/professionals/me/locations/${encodeURIComponent(existing.id)}`,
                    location,
                    "PATCH",
                  );
                } else {
                  await write("/api/v1/professionals/me/locations", {
                    ...location,
                    label: "Primary location",
                  });
                }
              } else {
                await write("/api/v1/clients/me", { city }, "PATCH");
              }
              onNext();
            },
            "We couldn’t save your location. Check your city and country and try again.",
          )
        }
      >
        <label className={styles.field}>
          City
          <input
            name="city"
            autoComplete="address-level2"
            defaultValue={current?.city ?? ""}
            maxLength={professional ? 100 : 80}
            required
          />
        </label>
        {professional && (
          <>
            <div className={styles.field}>
              <label htmlFor="onboarding-country">Country</label>
              <select
                id="onboarding-country"
                name="countryCode"
                autoComplete="country"
                defaultValue={savedLocation?.countryCode ?? ""}
                required
              >
                <option value="" disabled>
                  Choose a country
                </option>
                {COUNTRY_OPTIONS.map(({ code, label }) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {coordinates ? (
              <button
                className={styles.textButton}
                type="button"
                onClick={() => {
                  setCoordinates(undefined);
                  setLocationStatus("Coordinates removed from this update.");
                }}
              >
                Remove current coordinates
              </button>
            ) : (
              <button
                className={styles.textButton}
                type="button"
                disabled={locating || task.pending}
                onClick={locate}
              >
                {locating
                  ? "Getting your location…"
                  : "Use my current coordinates"}
              </button>
            )}
            <Feedback status={locationStatus} />
          </>
        )}
        <Feedback error={task.error} />
        <PrimaryButton pending={task.pending || locating}>
          Save and continue
        </PrimaryButton>
      </form>
      <p className={styles.related}>
        <button
          className={styles.textButton}
          type="button"
          onClick={onNext}
          disabled={task.pending}
        >
          Skip for now
        </button>
      </p>
    </>
  );
}

type WorldsState = {
  worlds: World[];
  memberships: string[];
  waitlists: string[];
};

function WorldStep({
  professional,
  onBack,
}: {
  professional: boolean;
  onBack: () => void;
}) {
  const [state, setState] = useState<WorldsState>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const task = useSubmit(true);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      request<{ data: World[] }>("/api/v1/worlds", options),
      request<{ data: { world: { slug: string } }[] }>(
        "/api/v1/waitlist/me",
        options,
      ),
      professional
        ? request<{ data: { slug: string }[] }>(
            "/api/v1/professionals/me/worlds",
            options,
          )
        : Promise.resolve({ data: [] }),
    ]).then(
      ([worlds, waitlists, memberships]) => {
        if (controller.signal.aborted) return;
        setState({
          worlds: worlds.data,
          memberships: memberships.data.map(({ slug }) => slug),
          waitlists: waitlists.data.map(({ world }) => world.slug),
        });
      },
      (cause) => {
        if (!controller.signal.aborted)
          setLoadError(
            errorMessage(cause, "We couldn’t load your Beauty Worlds."),
          );
      },
    );
    return () => controller.abort();
  }, [attempt, professional]);

  return (
    <>
      {!state && !loadError && (
        <p className={styles.related} role="status">
          Loading the Beauty Worlds…
        </p>
      )}
      <Feedback error={loadError || task.error} status={task.status} />
      {loadError && (
        <button
          className={styles.textButton}
          type="button"
          onClick={() => {
            setLoadError("");
            setAttempt(attempt + 1);
          }}
        >
          Try again
        </button>
      )}
      {state && (
        <ul className={styles.worldList}>
          {state.worlds.map(({ slug, name, capabilities }) => {
            const canJoin =
              professional && (capabilities.content || capabilities.booking);
            const member = state.memberships.includes(slug);
            const waiting = state.waitlists.includes(slug);
            return (
              <li key={slug} data-world={slug}>
                <div>
                  <strong>{name}</strong>
                  <span>
                    {capabilities.booking
                      ? "Booking open"
                      : "Booking coming soon"}
                  </span>
                </div>
                <div className={styles.worldActions}>
                  {canJoin && (
                    <button
                      disabled={task.pending || member}
                      type="button"
                      onClick={() =>
                        void task.run(async () => {
                          await write("/api/v1/professionals/me/worlds", {
                            world: slug,
                          });
                          setState({
                            ...state,
                            memberships: [...state.memberships, slug],
                          });
                          task.setStatus(`${name} was added to your profile.`);
                        }, `We couldn’t add ${name}. Try again.`)
                      }
                    >
                      {member ? "On your profile" : "Add World"}
                    </button>
                  )}
                  {capabilities.waitlist && (
                    <button
                      disabled={task.pending || waiting}
                      type="button"
                      onClick={() =>
                        void task.run(async () => {
                          await request(
                            `/api/v1/worlds/${encodeURIComponent(slug)}/waitlist`,
                            { method: "POST" },
                          );
                          setState({
                            ...state,
                            waitlists: [...state.waitlists, slug],
                          });
                          task.setStatus(`You joined the ${name} waitlist.`);
                        }, `We couldn’t join the ${name} waitlist. Try again.`)
                      }
                    >
                      {waiting ? "On the waitlist" : "Join waitlist"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className={styles.finish}>
        <Link className={styles.primaryLink} href="/account">
          Continue to my account
        </Link>
        <button
          className={styles.textButton}
          type="button"
          disabled={task.pending}
          onClick={onBack}
        >
          Back to location
        </button>
      </div>
    </>
  );
}

export function AccountHome({ account }: { account: Account }) {
  const router = useRouter();
  const task = useSubmit(true);
  const professional = account.role === "PROFESSIONAL";
  const [checklist, setChecklist] = useState<Checklist>();
  const [checklistError, setChecklistError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!professional) return;
    const controller = new AbortController();
    request<{ data: Checklist }>("/api/v1/professionals/me/onboarding", {
      signal: controller.signal,
    }).then(
      ({ data }) => {
        if (!controller.signal.aborted) setChecklist(data);
      },
      (cause) => {
        if (!controller.signal.aborted)
          setChecklistError(
            errorMessage(
              cause,
              "We couldn’t load your professional checklist.",
            ),
          );
      },
    );
    return () => controller.abort();
  }, [attempt, professional]);

  return (
    <AuthShell
      role={
        account.role === "ADMIN"
          ? undefined
          : professional
            ? "PROFESSIONAL"
            : "CLIENT"
      }
      title={account.role === "ADMIN" ? "Your StyleUp account" : "Your GlowID"}
      description={account.name}
    >
      <div className={styles.accountInfo}>
        <p>{account.email}</p>
        <p>
          {professional
            ? "Professional account"
            : account.role === "ADMIN"
              ? "Administrator account"
              : "Client account"}
        </p>
        {account.glowId && (
          <p>
            GlowID <strong>{account.glowId}</strong>
          </p>
        )}
      </div>
      {account.role === "CLIENT" && (
        <Link href="/glowfeed" className={styles.textButton}>
          Open GlowFeed
        </Link>
      )}
      {account.role === "ADMIN" && <AdminWaitlist />}
      {professional && (
        <div className={styles.checklist}>
          <h2>Professional setup</h2>
          {checklist ? (
            <>
              <p>
                {checklist.booking.ready
                  ? "Your account is ready for booking."
                  : "Your account is not ready for booking yet."}
              </p>
              <ul>
                {checklist.steps
                  .filter(({ key }) => key in CHECKLIST_LABELS)
                  .map(({ key, done }) => (
                    <li key={key}>
                      <span>{CHECKLIST_LABELS[key]}</span>
                      <strong>{done ? "Done" : "To do"}</strong>
                    </li>
                  ))}
              </ul>
            </>
          ) : checklistError ? (
            <>
              <Feedback error={checklistError} />
              <button
                className={styles.textButton}
                type="button"
                onClick={() => {
                  setChecklistError("");
                  setAttempt(attempt + 1);
                }}
              >
                Try again
              </button>
            </>
          ) : (
            <p role="status">Loading your checklist…</p>
          )}
        </div>
      )}
      <div className={styles.finish}>
        {account.role !== "ADMIN" && (
          <Link className={styles.primaryLink} href="/onboarding">
            {professional
              ? "Continue setup"
              : "Set location and explore Worlds"}
          </Link>
        )}
        <Link href="/#beauty-worlds">Explore Beauty Worlds</Link>
        <button
          className={styles.textButton}
          type="button"
          disabled={task.pending}
          onClick={() =>
            void task.run(async () => {
              await write("/api/auth/sign-out", {});
              router.replace("/login");
            }, "We couldn’t sign you out. Try again.")
          }
        >
          Sign out
        </button>
        <Feedback error={task.error} />
      </div>
    </AuthShell>
  );
}
