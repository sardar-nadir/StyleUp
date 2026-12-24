"use client";

import { useState } from "react";

import { Loading } from "@/components/ui/loading";
import { useSubmit } from "@/components/auth/auth-controls";
import { useRemote } from "@/components/booking/booking-shared";
import { COUNTRY_OPTIONS } from "@/lib/countries";

import {
  createLocation,
  deactivateLocation,
  getLocations,
  updateLocation,
  type Location,
  type LocationFields,
} from "./studio-api";
import { described, ErrorNote, Field, StudioScreen } from "./studio-shell";
import styles from "./studio.module.css";

const MAX_LOCATIONS = 10;

type Draft = {
  label: string;
  addressLine1: string;
  city: string;
  postalCode: string;
  countryCode: string;
  isAddressPublic: boolean;
};

const blank: Draft = {
  label: "",
  addressLine1: "",
  city: "",
  postalCode: "",
  countryCode: "",
  isAddressPublic: false,
};

function draftOf(location: Location): Draft {
  return {
    label: location.label,
    addressLine1: location.addressLine1 ?? "",
    city: location.city,
    postalCode: location.postalCode ?? "",
    countryCode: location.countryCode,
    isAddressPublic: location.isAddressPublic,
  };
}

function problems(draft: Draft) {
  const errors: Partial<Record<keyof Draft, string>> = {};
  if (!draft.label.trim()) errors.label = "Name this place, like “Studio Arc”.";
  else if (draft.label.trim().length > 80)
    errors.label = "Use 80 characters or fewer.";
  if (!draft.city.trim()) errors.city = "Enter the city.";
  if (!draft.countryCode) errors.countryCode = "Choose a country.";
  if (draft.addressLine1.trim().length > 120)
    errors.addressLine1 = "Use 120 characters or fewer.";
  if (draft.postalCode.trim().length > 20)
    errors.postalCode = "Use 20 characters or fewer.";
  return errors;
}

function fields(draft: Draft): LocationFields {
  return {
    label: draft.label.trim(),
    addressLine1: draft.addressLine1.trim() || null,
    city: draft.city.trim(),
    postalCode: draft.postalCode.trim() || null,
    countryCode: draft.countryCode,
    isAddressPublic: draft.isAddressPublic,
  };
}

/** Every place the professional works: add, edit, make primary, pause. */
export function StudioLocations() {
  const [state, retry] = useRemote(
    "locations",
    getLocations,
    "We couldn’t load your locations.",
  );
  return (
    <StudioScreen
      title="Locations"
      back="/studio/details"
      backLabel="Back to studio details"
      lede="Clients choose one when they book. Paused places keep their past appointments."
    >
      {state.status === "loading" ? (
        <Loading label="Loading your locations…" />
      ) : state.status === "ready" ? (
        <Places initial={state.data} />
      ) : (
        <ErrorNote
          message={
            state.status === "error" ? state.message : "We couldn’t find them."
          }
          retry={retry}
        />
      )}
    </StudioScreen>
  );
}

function Places({ initial }: { initial: Location[] }) {
  const [locations, setLocations] = useState(initial);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const task = useSubmit(true);

  const replace = (next: Location) =>
    setLocations((current) =>
      current.some((item) => item.id === next.id)
        ? current.map((item) =>
            item.id === next.id
              ? next
              : next.isPrimary
                ? { ...item, isPrimary: false }
                : item,
          )
        : [...current, next],
    );

  const reload = async () => setLocations(await getLocations());
  const sorted = [...locations].sort(
    (a, b) =>
      Number(b.isActive) - Number(a.isActive) ||
      Number(b.isPrimary) - Number(a.isPrimary),
  );

  return (
    <>
      <ul className={styles.changes}>
        {sorted.map((location) => (
          <li key={location.id} className={styles.notice}>
            {editing === location.id ? (
              <Editor
                initial={draftOf(location)}
                submitLabel="Save location"
                onCancel={() => setEditing(null)}
                onSave={async (draft) => {
                  replace(await updateLocation(location.id, fields(draft)));
                  setEditing(null);
                  task.setStatus(`${draft.label.trim()} saved.`);
                }}
              />
            ) : (
              <>
                <strong>{location.label}</strong>
                <span>
                  {[location.addressLine1, location.city, location.postalCode]
                    .filter(Boolean)
                    .join(", ")}
                </span>
                <span className={styles.fieldHint}>
                  {!location.isActive
                    ? "Paused: clients can’t book here"
                    : location.isPrimary
                      ? "Primary location"
                      : "Clients can book here"}
                  {location.isActive &&
                    (location.isAddressPublic
                      ? " · Street address shown"
                      : " · City shown")}
                </span>
                <div className={styles.changeActions}>
                  {location.isActive && (
                    <button
                      type="button"
                      className={styles.quiet}
                      onClick={() => setEditing(location.id)}
                    >
                      Edit
                    </button>
                  )}
                  {location.isActive && !location.isPrimary && (
                    <button
                      type="button"
                      className={styles.quiet}
                      disabled={task.pending}
                      onClick={() =>
                        void task.run(async () => {
                          replace(
                            await updateLocation(location.id, {
                              isPrimary: true,
                            }),
                          );
                          task.setStatus(`${location.label} is now primary.`);
                        }, "We couldn’t change the primary location.")
                      }
                    >
                      Make primary
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.quiet}
                    data-tone={location.isActive ? "danger" : undefined}
                    disabled={task.pending}
                    onClick={() =>
                      void task.run(async () => {
                        if (location.isActive) {
                          if (
                            !window.confirm(
                              `Pause ${location.label}? Clients won’t be able to book there. Existing appointments stay.`,
                            )
                          )
                            return;
                          await deactivateLocation(location.id);
                        } else {
                          await updateLocation(location.id, { isActive: true });
                        }
                        // The primary flag may move; read the list again.
                        await reload();
                        task.setStatus(
                          location.isActive
                            ? `${location.label} is paused.`
                            : `${location.label} is open again.`,
                        );
                      }, "We couldn’t update this location. Try again.")
                    }
                  >
                    {location.isActive ? "Pause" : "Open again"}
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <p className={styles.status} role="status">
        {task.status}
      </p>
      {task.error && <ErrorNote message={task.error} />}
      {editing === "new" ? (
        <div className={styles.notice}>
          <Editor
            initial={blank}
            submitLabel="Add location"
            onCancel={() => setEditing(null)}
            onSave={async (draft) => {
              replace(await createLocation(fields(draft)));
              setEditing(null);
              task.setStatus(`${draft.label.trim()} added.`);
            }}
          />
        </div>
      ) : locations.length < MAX_LOCATIONS ? (
        <p className={styles.note}>
          <button
            type="button"
            className={styles.outline}
            onClick={() => setEditing("new")}
          >
            Add a location
          </button>
        </p>
      ) : (
        <p className={styles.note}>
          You have {MAX_LOCATIONS} locations, the most a studio can keep.
        </p>
      )}
    </>
  );
}

function Editor({
  initial,
  submitLabel,
  onSave,
  onCancel,
}: {
  initial: Draft;
  submitLabel: string;
  onSave: (draft: Draft) => Promise<void>;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>(
    {},
  );
  const task = useSubmit(true);
  const key = submitLabel.replace(/\W/g, "");
  const input = (name: keyof Draft) => ({
    ...described(`${key}-${name}`, errors[name]),
    value: draft[name] as string,
    onChange: (event: { currentTarget: { value: string } }) =>
      setDraft({ ...draft, [name]: event.currentTarget.value }),
  });

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const found = problems(draft);
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) {
          document.getElementById(`${key}-${first}`)?.focus();
          return;
        }
        void task.run(
          () => onSave(draft),
          "We couldn’t save this location. Check the address and try again.",
        );
      }}
    >
      <Field label="Name" id={`${key}-label`} error={errors.label}>
        <input {...input("label")} maxLength={80} />
      </Field>
      <Field
        label="Address"
        id={`${key}-addressLine1`}
        error={errors.addressLine1}
      >
        <input
          {...input("addressLine1")}
          autoComplete="address-line1"
          maxLength={120}
        />
      </Field>
      <div className={styles.pair}>
        <Field label="City" id={`${key}-city`} error={errors.city}>
          <input
            {...input("city")}
            autoComplete="address-level2"
            maxLength={100}
          />
        </Field>
        <Field
          label="Postal code"
          id={`${key}-postalCode`}
          error={errors.postalCode}
        >
          <input
            {...input("postalCode")}
            autoComplete="postal-code"
            maxLength={20}
          />
        </Field>
      </div>
      <Field
        label="Country"
        id={`${key}-countryCode`}
        error={errors.countryCode}
      >
        <select {...input("countryCode")} autoComplete="country">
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
          checked={draft.isAddressPublic}
          onChange={(event) =>
            setDraft({ ...draft, isAddressPublic: event.currentTarget.checked })
          }
        />
        Show the street address on my public page
      </label>
      {task.error && <ErrorNote message={task.error} />}
      <div className={styles.cropActions}>
        <button className={styles.primary} disabled={task.pending}>
          {task.pending ? "Saving…" : submitLabel}
        </button>
        <button type="button" className={styles.outline} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
