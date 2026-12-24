"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";

import { useSubmit } from "@/components/auth/auth-controls";
import { useRemote } from "@/components/booking/booking-shared";
import { zoneName } from "@/components/booking/booking-time";
import {
  CENTERED,
  clampCrop,
  cropArea,
  loadPhoto,
  type Crop,
  type Photo,
} from "@/components/onboarding/photo-crop";
import { PhotoEditor } from "@/components/onboarding/photo-frame";
import { COUNTRY_OPTIONS } from "@/lib/countries";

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
  Field,
  nextSetup,
  StudioPhoto,
  StudioScreen,
  useSetupMode,
} from "./studio-shell";
import styles from "./studio.module.css";

const ZONES = Intl.supportedValuesOf("timeZone");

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
};

type Errors = Partial<Record<keyof Form, string>>;

function deviceZone() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return ZONES.includes(zone) ? zone : "UTC";
}

function formFrom(profile: StudioProfile, primary?: Location): Form {
  return {
    displayName: profile.displayName,
    businessName: profile.businessName ?? "",
    bio: profile.bio ?? "",
    websiteUrl: profile.websiteUrl ?? "",
    // New profiles start in UTC; suggest the device's zone instead.
    timezone: profile.timezone === "UTC" ? deviceZone() : profile.timezone,
    addressLine1: primary?.addressLine1 ?? "",
    city: primary?.city ?? "",
    postalCode: primary?.postalCode ?? "",
    countryCode: primary?.countryCode ?? "",
    isAddressPublic: primary?.isAddressPublic ?? false,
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
        <p className={styles.loading} role="status">
          Loading your details…
        </p>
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
  const [saved, setSaved] = useState(() => formFrom(initial, primary));
  const [form, setForm] = useState(saved);
  const [errors, setErrors] = useState<Errors>({});
  const [coordinates, setCoordinates] = useState<{
    latitude: number;
    longitude: number;
  }>();
  const [locating, setLocating] = useState("");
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
      const place: LocationFields = {
        addressLine1: orNull(form.addressLine1),
        city: form.city.trim(),
        postalCode: orNull(form.postalCode),
        countryCode: form.countryCode,
        isAddressPublic: form.isAddressPublic,
        ...coordinates,
      };
      const placeChanged =
        !primary ||
        coordinates !== undefined ||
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
          : await createLocation({
              ...place,
              label: orNull(form.businessName)?.slice(0, 80) ?? "Studio",
            });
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
        profile={profile}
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
            autoComplete="address-line1"
            placeholder="Add your street address"
            maxLength={120}
          />
        </Field>
        <div className={styles.pair}>
          <Field label="City" id="details-city" error={errors.city}>
            <input
              {...described("details-city", errors.city)}
              {...text("city")}
              autoComplete="address-level2"
              maxLength={100}
              required
            />
          </Field>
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
        </div>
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
            : "Clients see only your city until they book."}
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

        <details
          className={styles.disclosure}
          id="details-bio-group"
          open={!form.bio || Boolean(errors.bio)}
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
          hint={`Your hours and appointments use ${zoneName(form.timezone)}.`}
        >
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

/** The studio photo: shown in the portrait frame, chosen, framed and saved. */
function PhotoBlock({
  profile,
  onSaved,
}: {
  profile: StudioProfile;
  onSaved: (profile: StudioProfile) => void;
}) {
  const task = useSubmit(true);
  const [photo, setPhoto] = useState<Photo>();
  const [crop, setCrop] = useState<Crop>(CENTERED);
  const supported = profile.avatar !== undefined;

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    task.setError("");
    loadPhoto(file).then(
      (loaded) => {
        setPhoto(loaded);
        setCrop(CENTERED);
      },
      () =>
        task.setError(
          "This photo can’t be opened here. Choose a JPG, PNG or WebP.",
        ),
    );
  }

  if (photo)
    return (
      <div className={styles.cropper}>
        <PhotoEditor
          photo={photo}
          crop={crop}
          onCrop={(update) =>
            setCrop((value) => clampCrop(photo, update(value)))
          }
          frameClassName={styles.cropFrame}
          zoomClassName={styles.zoom}
        />
        <div className={styles.cropActions}>
          <button
            type="button"
            className={styles.primary}
            disabled={task.pending}
            onClick={() =>
              void task.run(async () => {
                onSaved(
                  await uploadStudioPhoto(photo.file, cropArea(photo, crop)),
                );
                URL.revokeObjectURL(photo.url);
                setPhoto(undefined);
              }, "We couldn’t save this photo. Try again or choose another.")
            }
          >
            {task.pending ? "Saving photo…" : "Use this photo"}
          </button>
          <button
            type="button"
            className={styles.outline}
            disabled={task.pending}
            onClick={() => {
              URL.revokeObjectURL(photo.url);
              setPhoto(undefined);
            }}
          >
            Cancel
          </button>
        </div>
        {task.error && <ErrorNote message={task.error} />}
      </div>
    );

  return (
    <div>
      <div className={styles.photoRow}>
        <StudioPhoto
          accessUrl={profile.avatar?.accessUrl}
          name={profile.displayName}
          sizes="84px"
          className={styles.photo}
        />
        {supported ? (
          <div>
            <label className={styles.photoButton}>
              {profile.avatar ? "Change photo" : "Add a photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                onChange={choose}
              />
            </label>
            {profile.avatar && (
              <button
                type="button"
                className={styles.quiet}
                disabled={task.pending}
                onClick={() =>
                  void task.run(async () => {
                    onSaved(await updateStudio({ avatarMediaId: null }));
                  }, "We couldn’t remove the photo. Try again.")
                }
              >
                Remove photo
              </button>
            )}
          </div>
        ) : (
          <p className={styles.fieldHint}>
            Profile photos arrive with the next StyleUp update.
          </p>
        )}
      </div>
      {task.error && <ErrorNote message={task.error} />}
    </div>
  );
}
