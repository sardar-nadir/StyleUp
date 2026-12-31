"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

/** The saved booking path never changes while this screen is open. */
const noSubscription = () => () => {};

import { Feedback, useSubmit } from "@/components/auth/auth-controls";
import { WORLDS } from "@/components/landing/content";
import { ActionButton } from "@/components/ui/action";
import { isBookingPath, peekReturn } from "@/lib/return-path";
import { request, write, type Account } from "@/lib/styleup-api";

import {
  CENTERED,
  clampCrop,
  cropArea,
  loadPhoto,
  type Crop,
  type Photo,
} from "./photo-crop";
import { FramedPhoto, PhotoEditor } from "./photo-frame";
import { uploadProfilePhoto } from "./profile-photo";
import styles from "./client-onboarding.module.css";

/** Step 1 of 4 is creating the account; onboarding covers steps 2 to 4. */
type Step = 2 | 3 | 4 | 5;
const TOTAL_STEPS = 4;

/** Suggested neighborhoods for the Brooklyn pilot. */
const BROOKLYN_AREAS = [
  "Williamsburg, Brooklyn",
  "Bushwick, Brooklyn",
  "Park Slope, Brooklyn",
  "Bed-Stuy, Brooklyn",
  "Crown Heights, Brooklyn",
  "Fort Greene, Brooklyn",
  "Greenpoint, Brooklyn",
  "Flatbush, Brooklyn",
  "Bay Ridge, Brooklyn",
  "Downtown Brooklyn",
];

/** The same category image for every client. */
const WORLD_IMAGES: Record<string, string> = {
  hair: "/styleup/hero-hair.webp",
  nails: "/styleup/tile-nails.webp",
  makeup: "/styleup/hero-makeup.webp",
  skin: "/styleup/tile-skin.webp",
  eyes: "/styleup/hero-eyes.webp",
  body: "/styleup/hero-body.webp",
};

/**
 * The furthest step reached, kept in this browser so a refresh resumes there.
 * Saved answers come back from the profile; skipping a step is only known here.
 */
const progressKey = (account: Account) =>
  `styleup.onboarding.${account.glowId ?? "client"}`;

function savedStep(account: Account): Step {
  try {
    const step = Number(window.localStorage.getItem(progressKey(account)));
    return step === 3 || step === 4 || step === 5 ? step : 2;
  } catch {
    return 2;
  }
}

export function ClientOnboarding({ account }: { account: Account }) {
  return (
    <div className={styles.canvas}>
      <Steps account={account} />
    </div>
  );
}

function Steps({ account }: { account: Account }) {
  const [step, setStep] = useState<Step>(() => savedStep(account));
  const [photo, setPhoto] = useState<Photo>();
  const [crop, setCrop] = useState<Crop>(CENTERED);
  // The uploaded (framed) image, shown on the welcome screen.
  const [savedPortrait, setSavedPortrait] = useState<string>();
  const [city, setCity] = useState("");
  const [worlds, setWorlds] = useState<string[]>([]);
  const [saved, setSaved] = useState<{ city: string; worlds: string[] }>({
    city: "",
    worlds: [],
  });

  // Prefill from the profile, so a returning client sees their choices.
  useEffect(() => {
    const controller = new AbortController();
    request<{ data: { city: string | null; worlds?: string[] } }>(
      "/api/v1/clients/me",
      { signal: controller.signal },
    ).then(
      ({ data }) => {
        if (controller.signal.aborted) return;
        setSaved({ city: data.city ?? "", worlds: data.worlds ?? [] });
        setCity((value) => value || (data.city ?? ""));
        setWorlds((value) => (value.length ? value : (data.worlds ?? [])));
      },
      () => undefined,
    );
    return () => controller.abort();
  }, []);

  useEffect(() => () => photo && URL.revokeObjectURL(photo.url), [photo]);
  useEffect(() => {
    if (savedPortrait) return () => URL.revokeObjectURL(savedPortrait);
  }, [savedPortrait]);

  function go(next: Step) {
    setStep(next);
    try {
      window.localStorage.setItem(progressKey(account), String(next));
    } catch {
      // Storage can be unavailable (private mode); the flow still works.
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() =>
      document
        .getElementById("onboarding-heading")
        ?.focus({ preventScroll: true }),
    );
  }

  if (step === 5) {
    return (
      <Welcome
        name={account.name}
        glowId={account.glowId}
        portrait={savedPortrait}
      />
    );
  }

  return (
    <main className={styles.screen}>
      <ProfilePreview
        name={account.name}
        glowId={account.glowId}
        photo={photo}
        crop={crop}
        city={city}
        worlds={worlds}
      />
      <div className={styles.column} key={step}>
        <Progress step={step} />
        {step === 2 && (
          <PhotoStep
            photo={photo}
            crop={crop}
            onCrop={(update) =>
              photo && setCrop((value) => clampCrop(photo, update(value)))
            }
            onPhoto={(value) => {
              setPhoto(value);
              setCrop(CENTERED);
            }}
            onSaved={(image) => {
              setSavedPortrait(URL.createObjectURL(image));
              go(3);
            }}
            onSkip={() => go(3)}
          />
        )}
        {step === 3 && (
          <LocationStep
            city={city}
            onCity={setCity}
            savedCity={saved.city}
            onSaved={(value) => {
              setSaved((current) => ({ ...current, city: value }));
              go(4);
            }}
          />
        )}
        {step === 4 && (
          <WorldsStep
            worlds={worlds}
            onWorlds={setWorlds}
            savedWorlds={saved.worlds}
            onSaved={(value) => {
              setSaved((current) => ({ ...current, worlds: value }));
              go(5);
            }}
          />
        )}
      </div>
    </main>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <div className={styles.progress}>
      <div className={styles.bars} aria-hidden="true">
        {Array.from({ length: TOTAL_STEPS }, (_, index) => (
          <span key={index} data-done={index < step} />
        ))}
      </div>
      <p>
        Step {step} of {TOTAL_STEPS}
      </p>
    </div>
  );
}

/**
 * Wide screens only: the left half, on the World blend, shows the profile
 * taking shape as the client answers. It repeats what the form already says,
 * so it is hidden from assistive technology.
 */
function ProfilePreview({
  name,
  glowId,
  photo,
  crop,
  city,
  worlds,
}: {
  name: string;
  glowId: string | null;
  photo?: Photo;
  crop: Crop;
  city: string;
  worlds: string[];
}) {
  const chosen = WORLDS.filter(({ slug }) => worlds.includes(slug));
  const area = city.trim();
  return (
    <aside className={`world-blend ${styles.aside}`} aria-hidden="true">
      <div className={styles.card}>
        <span className={styles.cardRing}>
          {photo ? (
            <FramedPhoto
              className={styles.cardPortrait}
              photo={photo}
              crop={crop}
            />
          ) : (
            <span className={styles.cardPortrait}>
              <svg viewBox="0 0 48 48" width="44" height="44">
                <circle cx="24" cy="17" r="8" />
                <path d="M8 42c2-9 8.5-13 16-13s14 4 16 13" />
              </svg>
            </span>
          )}
        </span>
        <p className={styles.cardName}>{name}</p>
        {glowId && <p className={styles.cardHandle}>@{glowId}</p>}
        <div className={styles.cardDetails}>
          <p className={styles.cardArea} data-empty={!area || undefined}>
            <svg viewBox="0 0 16 16" width="14" height="14">
              <path d="M8 14.5s5-4.3 5-8.2a5 5 0 0 0-10 0c0 3.9 5 8.2 5 8.2Z" />
              <circle cx="8" cy="6.3" r="1.8" />
            </svg>
            {area || "Your area"}
          </p>
          <ul className={styles.cardWorlds}>
            {chosen.length ? (
              chosen.map(({ slug, name: world }) => (
                <li key={slug} data-world={slug}>
                  {world}
                </li>
              ))
            ) : (
              <li className={styles.cardEmpty}>Your Worlds</li>
            )}
          </ul>
        </div>
      </div>
      <div className={styles.asideFoot}>
        <p className={styles.asideTitle}>
          One GlowID.
          <br />
          Six Beauty Worlds.
        </p>
        <p className={styles.asideNote}>Your profile fills in as you go.</p>
      </div>
    </aside>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <h1 id="onboarding-heading" className={styles.title} tabIndex={-1}>
      {children}
    </h1>
  );
}

function PrimaryButton({
  children,
  pending,
  disabled,
  onClick,
  type = "button",
}: {
  children: ReactNode;
  pending?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  type?: "button" | "submit";
}) {
  return (
    <button
      className={styles.primary}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------- Step 2 */

const PHOTO_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif";

function PhotoStep({
  photo,
  crop,
  onCrop,
  onPhoto,
  onSaved,
  onSkip,
}: {
  photo?: Photo;
  crop: Crop;
  onCrop: (update: (crop: Crop) => Crop) => void;
  onPhoto: (photo: Photo) => void;
  onSaved: (image: Blob) => void;
  onSkip: () => void;
}) {
  const task = useSubmit(true);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const photoLocked = readingPhoto || task.pending;

  function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    // Clear it, so choosing the same file again still triggers a change.
    input.value = "";
    if (!file || photoLocked) return;
    if (!file.type.startsWith("image/")) {
      task.setError("Choose a photo: JPG, PNG, WebP or HEIC.");
      return;
    }
    task.setError("");
    setReadingPhoto(true);
    void loadPhoto(file)
      .then(onPhoto, () =>
        task.setError(
          "This browser can’t open that photo. Choose a JPG, PNG or WebP.",
        ),
      )
      .finally(() => setReadingPhoto(false));
  }

  return (
    <>
      <Heading>Put a face to the name</Heading>
      {photo ? (
        <>
          <PhotoEditor
            photo={photo}
            crop={crop}
            onCrop={onCrop}
            disabled={photoLocked}
            frameClassName={
              photoLocked
                ? styles.portrait
                : `${styles.portrait} ${styles.portraitEditable}`
            }
            zoomClassName={styles.zoom}
          />
          <p className={styles.hint}>
            Drag to reposition. Pinch or slide to zoom.
          </p>
        </>
      ) : (
        <div className={styles.portrait}>
          <span className={styles.portraitEmpty} aria-hidden="true">
            <svg viewBox="0 0 48 48" width="56" height="56">
              <circle cx="24" cy="17" r="8" />
              <path d="M8 42c2-9 8.5-13 16-13s14 4 16 13" />
            </svg>
          </span>
        </div>
      )}
      <div className={styles.photoActions}>
        <button
          className={styles.outline}
          type="button"
          disabled={photoLocked}
          onClick={() => camera.current?.click()}
        >
          {photo ? "Retake" : "Take photo"}
        </button>
        <button
          className={styles.outline}
          type="button"
          disabled={photoLocked}
          onClick={() => library.current?.click()}
        >
          {photo ? "Choose another" : "Choose photo"}
        </button>
        <input
          ref={camera}
          className="sr-only"
          type="file"
          accept={PHOTO_TYPES}
          disabled={photoLocked}
          capture="user"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => pick(event.currentTarget)}
        />
        <input
          ref={library}
          className="sr-only"
          type="file"
          accept={PHOTO_TYPES}
          disabled={photoLocked}
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => pick(event.currentTarget)}
        />
      </div>
      <div className={styles.footer}>
        <Feedback error={task.error} />
        <PrimaryButton
          pending={task.pending}
          disabled={!photo || readingPhoto}
          onClick={() =>
            photo &&
            void task.run(async () => {
              onSaved(
                await uploadProfilePhoto(photo.file, cropArea(photo, crop)),
              );
            }, "We couldn’t save your photo. Try again, or skip for now.")
          }
        >
          {task.pending ? "Saving your photo…" : "Use this photo"}
        </PrimaryButton>
        <button
          className={styles.skip}
          type="button"
          disabled={photoLocked}
          onClick={onSkip}
        >
          Skip for now
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------- Step 3 */

function LocationStep({
  city,
  onCity,
  savedCity,
  onSaved,
}: {
  city: string;
  onCity: (value: string) => void;
  savedCity: string;
  onSaved: (value: string) => void;
}) {
  const task = useSubmit(true);
  const inputId = useId();
  const listId = useId();
  const hintId = `${inputId}-hint`;
  const query = city.trim().toLowerCase();
  const suggestions = useMemo(
    () =>
      (query
        ? BROOKLYN_AREAS.filter((area) => area.toLowerCase().includes(query))
        : BROOKLYN_AREAS
      ).slice(0, 3),
    [query],
  );

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        const value = city.trim();
        void task.run(async () => {
          if (value && value !== savedCity) {
            await write("/api/v1/clients/me", { city: value }, "PATCH");
          }
          onSaved(value);
        }, "We couldn’t save your location. Try again.");
      }}
    >
      <Heading>Where are you?</Heading>
      <p id={hintId} className={styles.description}>
        We’re starting in Brooklyn. You can enter any city or ZIP code.
      </p>
      <label className={styles.label} htmlFor={inputId}>
        City or ZIP code
      </label>
      <input
        id={inputId}
        className={styles.input}
        value={city}
        maxLength={80}
        autoComplete="address-level2"
        placeholder="Williamsburg, Brooklyn"
        aria-controls={listId}
        aria-describedby={hintId}
        onChange={(event) => onCity(event.currentTarget.value)}
      />
      <ul
        id={listId}
        className={styles.suggestions}
        aria-label="Brooklyn suggestions"
      >
        {suggestions.map((area) => (
          <li key={area}>
            <button
              type="button"
              aria-pressed={city === area}
              onClick={() => onCity(area)}
            >
              {area}
              <svg
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.footer}>
        <Feedback error={task.error} />
        <PrimaryButton type="submit" pending={task.pending}>
          Continue
        </PrimaryButton>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------- Step 4 */

function WorldsStep({
  worlds,
  onWorlds,
  savedWorlds,
  onSaved,
}: {
  worlds: string[];
  onWorlds: (value: string[]) => void;
  savedWorlds: string[];
  onSaved: (value: string[]) => void;
}) {
  const task = useSubmit(true);
  const same =
    worlds.length === savedWorlds.length &&
    worlds.every((slug) => savedWorlds.includes(slug));

  return (
    <>
      <Heading>Which Worlds are yours?</Heading>
      <p className={styles.description}>
        Pick any. This shapes your feed, not what you can book.
      </p>
      <ul className={styles.worlds} aria-label="Beauty Worlds">
        {WORLDS.map(({ slug, name }) => {
          const chosen = worlds.includes(slug);
          return (
            <li key={slug} data-world={slug}>
              <button
                type="button"
                aria-pressed={chosen}
                onClick={() =>
                  onWorlds(
                    chosen
                      ? worlds.filter((value) => value !== slug)
                      : [...worlds, slug],
                  )
                }
              >
                <span className={styles.worldImage}>
                  <Image
                    src={WORLD_IMAGES[slug]}
                    alt=""
                    fill
                    sizes="(min-width: 960px) 170px, (min-width: 480px) 220px, 50vw"
                  />
                </span>
                <span className={styles.worldLabel}>
                  {name}
                  <svg
                    viewBox="0 0 16 16"
                    width="12"
                    height="12"
                    aria-hidden="true"
                  >
                    {chosen ? (
                      <path d="M3 8.5l3.2 3L13 4.5" />
                    ) : (
                      <path d="M8 3v10M3 8h10" />
                    )}
                  </svg>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className={styles.footer}>
        <Feedback error={task.error} />
        <PrimaryButton
          pending={task.pending}
          onClick={() =>
            void task.run(async () => {
              if (!same) {
                await write("/api/v1/clients/me", { worlds }, "PATCH");
              }
              onSaved(worlds);
            }, "We couldn’t save your Worlds. Try again.")
          }
        >
          Continue
        </PrimaryButton>
      </div>
    </>
  );
}

/* ------------------------------------------------------------- Step 5 */

function Welcome({
  name,
  glowId,
  portrait,
}: {
  name: string;
  glowId: string | null;
  portrait?: string;
}) {
  const router = useRouter();
  // The page they tried to open as a guest, often a booking, read after
  // hydration (storage is client-only).
  const back = useSyncExternalStore(
    noSubscription,
    peekReturn,
    () => undefined,
  );
  // The whole name: names do not reliably split into a first and last part.
  const display = name.trim();
  const initials = display
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <main className={styles.welcome}>
      <div className={styles.welcomePanel}>
        <span className={styles.cardRing} aria-hidden="true">
          <span className={styles.cardPortrait}>
            {portrait ? (
              <Image src={portrait} alt="" fill unoptimized />
            ) : (
              initials || "S"
            )}
          </span>
        </span>
        <h1
          id="onboarding-heading"
          className={styles.welcomeTitle}
          tabIndex={-1}
        >
          {display ? `You’re in, ${display}.` : "You’re in."}
        </h1>
        {glowId && <p className={styles.welcomeHandle}>@{glowId}</p>}
        <ActionButton
          variant="signature"
          className={styles.welcomeAction}
          onClick={() => router.push(back ?? "/glowfeed")}
        >
          {!back
            ? "Open GlowFeed"
            : isBookingPath(back)
              ? "Continue booking"
              : "Continue"}
        </ActionButton>
      </div>
    </main>
  );
}
