"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, useState, type ChangeEvent } from "react";

import { Loading } from "@/components/ui/loading";
import { useSubmit } from "@/components/auth/auth-controls";
import { COMES_TO_YOU } from "@/components/booking/booking-api";
import { useRemote } from "@/components/booking/booking-shared";
import { zoneName } from "@/components/booking/booking-time";
import { COUNTRY_OPTIONS } from "@/lib/countries";

import { PhotoBlock } from "./photo-block";
import {
  createLocation,
  getLocations,
  getStudio,
  updateLocation,
  updateStudio,
  uploadStudioPhoto,
  type Location,
  type LocationFields,
  type ProfilePatch,
  type StudioProfile,
} from "./studio-api";
import {
  Arrow,
  described,
  ErrorNote,
  PanelContext,
  Field,
  nextSetup,
  StudioScreen,
  useSetupMode,
} from "./studio-shell";
import styles from "./studio.module.css";

const ZONES = Intl.supportedValuesOf("timeZone");

/** Setup is for the pilot only, so its place and time zone are fixed. */
const PILOT = {
  city: "Brooklyn",
  countryCode: "US",
  timezone: "America/New_York",
};

type Form = {
  displayName: string;
  businessName: string;
  bio: string;
  websiteUrl: string;
  timezone: string;
  addressLine1: string;
  city: string;
  postalCode: string;
  countryCode: string;
  isAddressPublic: boolean;
  /** Works at the client's place, so there is no address to give. */
  travels: boolean;
};

type Errors = Partial<Record<keyof Form, string>>;

function formFrom(
  profile: StudioProfile,
  setup: boolean,
  primary?: Location,
): Form {
  return {
    displayName: profile.displayName,
    businessName: profile.businessName ?? "",
    bio: profile.bio ?? "",
    websiteUrl: profile.websiteUrl ?? "",
    // New profiles start in UTC; suggest the pilot's zone.
    timezone: profile.timezone !== "UTC" ? profile.timezone : PILOT.timezone,
    addressLine1: primary?.addressLine1 ?? "",
    city: primary?.city ?? "",
    postalCode: primary?.postalCode ?? "",
    countryCode: primary?.countryCode ?? "",
    isAddressPublic: primary?.isAddressPublic ?? false,
    travels: primary?.label === COMES_TO_YOU,
    ...(setup && PILOT),
  };
}

function check(form: Form): Errors {
  const errors: Errors = {};
  if (!form.displayName.trim()) errors.displayName = "Enter your name.";
  else if (form.displayName.trim().length > 80)
    errors.displayName = "Use 80 characters or fewer.";
  if (form.businessName.trim().length > 120)
    errors.businessName = "Use 120 characters or fewer.";
  if (form.addressLine1.trim().length > 120)
    errors.addressLine1 = "Use 120 characters or fewer.";
  if (!form.city.trim()) errors.city = "Enter the city your studio is in.";
  else if (form.city.trim().length > 100)
    errors.city = "Use 100 characters or fewer.";
  if (form.postalCode.trim().length > 20)
    errors.postalCode = "Use 20 characters or fewer.";
  if (!form.countryCode) errors.countryCode = "Choose a country.";
  if (form.bio.trim().length > 1000)
    errors.bio = `Shorten your biography to 1,000 characters (now ${form.bio.trim().length}).`;
  const site = form.websiteUrl.trim();
  if (site) {
    try {
      const url = new URL(site);
      if (url.protocol !== "https:" || url.username || url.password)
        throw new Error();
    } catch {
      errors.websiteUrl = "Enter a full address that starts with https://.";
    }
  }
  return errors;
}

const orNull = (value: string) => value.trim() || null;

async function loadDetails(signal: AbortSignal) {
  const [profile, locations] = await Promise.all([
    getStudio(signal),
    getLocations(signal),
  ]);
  return { profile, locations };
}

/** Studio details: name, studio, address, biography, time zone and photo. */
export function StudioDetails() {
  const [state, retry] = useRemote(
    "details",
    loadDetails,
    "We couldn’t load your studio details.",
  );
  const setup = useSetupMode();

  if (state.status === "ready")
    return <Details {...state.data} setup={setup} />;
  return (
    <StudioScreen title="Studio details" setup={setup ? "details" : undefined}>
      {state.status === "loading" ? (
        <Loading label="Loading your details…" />
      ) : (
        <ErrorNote
          message={
            state.status === "error"
              ? state.message
              : "We couldn’t find your studio."
          }
          retry={retry}
        />
      )}
    </StudioScreen>
  );
}

function Details({
  profile: initial,
  locations: initialLocations,
  setup,
}: {
  profile: StudioProfile;
  locations: Location[];
  setup: boolean;
}) {
  const router = useRouter();
  const task = useSubmit(true);
  const [profile, setProfile] = useState(initial);
  const [locations, setLocations] = useState(initialLocations);
  const active = locations.filter((location) => location.isActive);
  const primary = active.find((location) => location.isPrimary) ?? active[0];
  const [saved, setSaved] = useState(() => formFrom(initial, setup, primary));
  const [form, setForm] = useState(saved);
  const [errors, setErrors] = useState<Errors>({});
  const [coordinates, setCoordinates] = useState<{
    latitude: number;
    longitude: number;
  }>();
  const [locating, setLocating] = useState("");
  // Opened from the GlowID page, the bio is what people came to edit.
  const inPanel = useContext(PanelContext) !== null;
  const dirty =
    JSON.stringify(form) !== JSON.stringify(saved) || coordinates !== undefined;

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
    task.setStatus("");
  }

  const text = (key: keyof Form) => ({
    value: form[key] as string,
    onChange: (
      event: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => set(key, event.currentTarget.value as never),
  });

  function locate() {
    if (!navigator.geolocation) {
      setLocating("Location access isn’t available in this browser.");
      return;
    }
    setLocating("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setCoordinates({
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
        setLocating("Map position added. Save to keep it.");
      },
      () =>
        setLocating("We couldn’t get your location. Your address still works."),
      { timeout: 10_000, maximumAge: 0 },
    );
  }

  async function save() {
    const found = check(form);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`details-${first}`)?.focus();
      if (first === "bio")
        (
          document.getElementById(
            "details-bio-group",
          ) as HTMLDetailsElement | null
        )?.setAttribute("open", "");
      return;
    }
    await task.run(async () => {
      const patch: ProfilePatch = {};
      const name = form.displayName.trim();
      if (name !== profile.displayName) patch.displayName = name;
      if (orNull(form.businessName) !== profile.businessName)
        patch.businessName = orNull(form.businessName);
      if (orNull(form.bio) !== profile.bio) patch.bio = orNull(form.bio);
      if (orNull(form.websiteUrl) !== profile.websiteUrl)
        patch.websiteUrl = orNull(form.websiteUrl);
      if (form.timezone !== profile.timezone) patch.timezone = form.timezone;
      const { travels } = form;
      const studioName = orNull(form.businessName)?.slice(0, 80) ?? "Studio";
      const place: LocationFields = {
        // A place keeps its own name unless it starts or stops being a visit.
        label: travels
          ? COMES_TO_YOU
          : !primary || primary.label === COMES_TO_YOU
            ? studioName
            : primary.label,
        addressLine1: travels ? null : orNull(form.addressLine1),
        city: form.city.trim(),
        postalCode: travels ? null : orNull(form.postalCode),
        countryCode: form.countryCode,
        isAddressPublic: !travels && form.isAddressPublic,
        ...(travels ? { latitude: null, longitude: null } : coordinates),
      };
      const placeChanged =
        !primary ||
        coordinates !== undefined ||
        place.label !== primary.label ||
        place.addressLine1 !== primary.addressLine1 ||
        place.city !== primary.city ||
        place.postalCode !== primary.postalCode ||
        place.countryCode !== primary.countryCode ||
        place.isAddressPublic !== primary.isAddressPublic;

      // The profile first, so a rejected bio or name changes nothing else.
      const nextProfile = Object.keys(patch).length
        ? await updateStudio(patch)
        : profile;
      setProfile(nextProfile);
      if (placeChanged) {
        const location = primary
          ? await updateLocation(primary.id, place)
          : await createLocation(place);
        setLocations((current) => [
          ...current.filter((item) => item.id !== location.id),
          location,
        ]);
      }
      const savedForm: Form = {
        ...form,
        displayName: nextProfile.displayName,
        businessName: nextProfile.businessName ?? "",
        bio: nextProfile.bio ?? "",
        websiteUrl: nextProfile.websiteUrl ?? "",
        timezone: nextProfile.timezone,
      };
      setSaved(savedForm);
      setForm(savedForm);
      setCoordinates(undefined);
      setLocating("");
      if (setup) router.push(nextSetup("details"));
      else task.setStatus("Changes saved.");
    }, "We couldn’t save your details. Check the fields and try again.");
  }

  return (
    <StudioScreen
      title="Studio details"
      setup={setup ? "details" : undefined}
      dirty={dirty}
    >
      <PhotoBlock
        avatar={profile.avatar}
        name={profile.displayName}
        upload={uploadStudioPhoto}
        remove={() => updateStudio({ avatarMediaId: null })}
        onSaved={(next) => {
          setProfile(next);
          task.setStatus("Photo saved.");
        }}
      />
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field
          label="Professional name"
          id="details-displayName"
          error={errors.displayName}
        >
          <input
            {...described("details-displayName", errors.displayName)}
            {...text("displayName")}
            autoComplete="name"
            maxLength={80}
            required
          />
        </Field>
        <Field
          label="Studio"
          id="details-businessName"
          error={errors.businessName}
        >
          <input
            {...described("details-businessName", errors.businessName)}
            {...text("businessName")}
            autoComplete="organization"
            placeholder="Your studio or salon name"
            maxLength={120}
          />
        </Field>
        <Field
          label="Address"
          id="details-addressLine1"
          error={errors.addressLine1}
        >
          <input
            {...described("details-addressLine1", errors.addressLine1)}
            {...text("addressLine1")}
            value={form.travels ? "" : form.addressLine1}
            autoComplete="address-line1"
            placeholder={
              form.travels ? "Not needed" : "Add your street address"
            }
            maxLength={120}
            disabled={form.travels}
          />
        </Field>
        <div>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={form.travels}
              onChange={(event) => {
                set("travels", event.currentTarget.checked);
                setCoordinates(undefined);
                setLocating("");
              }}
              aria-describedby="details-travels-hint"
            />
            I travel to my clients
          </label>
          <p className={styles.fieldHint} id="details-travels-hint">
            {form.travels
              ? `Your page says “${COMES_TO_YOU}”. Clients give their address when they book.`
              : "For barbers and stylists who go to the client’s place."}
          </p>
        </div>
        <div className={form.travels ? undefined : styles.pair}>
          <Field
            label="City"
            id="details-city"
            error={errors.city}
            hint={setup ? "Only Brooklyn for now." : undefined}
          >
            <input
              {...described(
                "details-city",
                errors.city,
                setup ? "hint" : undefined,
              )}
              {...text("city")}
              autoComplete="address-level2"
              maxLength={100}
              readOnly={setup}
              required
            />
          </Field>
          {!form.travels && (
            <Field
              label="Postal code"
              id="details-postalCode"
              error={errors.postalCode}
            >
              <input
                {...described("details-postalCode", errors.postalCode)}
                {...text("postalCode")}
                autoComplete="postal-code"
                maxLength={20}
              />
            </Field>
          )}
        </div>
        {!setup && (
          <Field
            label="Country"
            id="details-countryCode"
            error={errors.countryCode}
          >
            <select
              {...described("details-countryCode", errors.countryCode)}
              {...text("countryCode")}
              autoComplete="country"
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
          </Field>
        )}
        {!form.travels && (
          <>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={form.isAddressPublic}
                onChange={(event) =>
                  set("isAddressPublic", event.currentTarget.checked)
                }
              />
              Show the street address on my public page
            </label>
            <p className={styles.fieldHint}>
              {form.isAddressPublic
                ? "Clients see your street and postal code."
                : "Clients see only your city until you confirm their visit."}
            </p>
            <div>
              <button
                type="button"
                className={styles.quiet}
                onClick={locate}
                disabled={locating === "Finding your location…"}
              >
                Use my current location for the map
              </button>
              <p className={styles.status} role="status">
                {locating}
              </p>
            </div>
          </>
        )}

        <details
          className={styles.disclosure}
          id="details-bio-group"
          open={inPanel || !form.bio || Boolean(errors.bio)}
        >
          <summary>Biography</summary>
          <div>
            <Field
              label="About you"
              id="details-bio"
              error={errors.bio}
              hint={`Clients read this on your page. Needed to publish. ${form.bio.trim().length} of 1,000.`}
            >
              <textarea
                {...described("details-bio", errors.bio, "hint")}
                {...text("bio")}
                maxLength={1000}
                placeholder="What you’re known for, in a sentence or two"
              />
            </Field>
          </div>
        </details>

        <Field
          label="Time zone"
          id="details-timezone"
          hint={
            setup
              ? "Brooklyn’s time. Your hours and appointments use it."
              : `Your hours and appointments use ${zoneName(form.timezone)}.`
          }
        >
          {setup ? (
            <input
              {...described("details-timezone", undefined, "hint")}
              value={zoneName(form.timezone)}
              readOnly
            />
          ) : (
            <select
              {...described("details-timezone", undefined, "hint")}
              {...text("timezone")}
            >
              {ZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field
          label="Website (optional)"
          id="details-websiteUrl"
          error={errors.websiteUrl}
        >
          <input
            {...described("details-websiteUrl", errors.websiteUrl)}
            {...text("websiteUrl")}
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder="https://"
            maxLength={300}
          />
        </Field>

        {!setup && (
          <Link href="/studio/locations" className={styles.row}>
            <span className={styles.rowLabel}>Locations</span>
            <span className={styles.rowMeta}>
              {active.length === 1 ? "1 place" : `${active.length} places`}
            </span>
            <Arrow />
          </Link>
        )}

        {task.error && <ErrorNote message={task.error} />}
        <div className={styles.footer}>
          <p className={styles.status} role="status">
            {task.status}
          </p>
          <button className={styles.primary} disabled={task.pending}>
            {task.pending
              ? "Saving…"
              : setup
                ? "Save and continue"
                : "Save changes"}
          </button>
        </div>
      </form>
    </StudioScreen>
  );
}
