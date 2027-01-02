"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent } from "react";

import { Loading } from "@/components/ui/loading";
import { useSubmit } from "@/components/auth/auth-controls";
import { useRemote } from "@/components/booking/booking-shared";
import { durationLabel } from "@/components/booking/booking-time";
import {
  FEED_WORLD,
  formatPrice,
  signedImageUrl,
} from "@/components/glowfeed/feed-api";
import { LookPhoto } from "@/components/glowfeed/feed-media";
import { usePhotoUploads } from "@/components/onboarding/use-photo-uploads";

import {
  archiveLook,
  createLook,
  getMemberships,
  getMyLook,
  getMyLooks,
  getServices,
  joinWorld,
  updateLook,
  type OwnedLook,
  type Service,
} from "./studio-api";
import {
  described,
  ErrorNote,
  Field,
  nextSetup,
  StudioScreen,
  useExit,
  useSetupMode,
} from "./studio-shell";
import styles from "./studio.module.css";

const MAX_IMAGES = 10;
/** Some systems give HEIC files no type, so the name counts too. */
const isPhoto = (file: File) =>
  file.type.startsWith("image/") || /\.hei[cf]$/i.test(file.name);
const hasFiles = (event: DragEvent) =>
  event.dataTransfer.types.includes("Files");

function cover(look: OwnedLook) {
  return [...look.images].sort((a, b) => a.position - b.position)[0];
}

/** Your Looks: the portfolio grid, newest first, with drafts marked. */
export function StudioLooks() {
  const setup = useSetupMode();
  const router = useRouter();
  const [state, retry] = useRemote(
    "looks",
    (signal) => getMyLooks(signal),
    "We couldn’t load your Looks.",
    "studio:looks",
  );
  const add = setup ? "/studio/looks/new?setup=1" : "/studio/looks/new";

  return (
    <StudioScreen
      title="Your Looks"
      setup={setup ? "looks" : undefined}
      action={
        <Link href={add} className={styles.add}>
          + Add Look
        </Link>
      }
    >
      {state.status === "loading" ? (
        <Loading label="Loading your Looks…" />
      ) : state.status !== "ready" ? (
        <ErrorNote
          message={
            state.status === "error" ? state.message : "We couldn’t find them."
          }
          retry={retry}
        />
      ) : state.data.items.length ? (
        <ul className={styles.lookGrid}>
          {state.data.items.map((look) => {
            const image = cover(look);
            return (
              <li key={look.id}>
                <Link
                  href={`/studio/looks/${look.id}${setup ? "?setup=1" : ""}`}
                  className={styles.lookCard}
                  aria-label={`Edit ${look.title}${look.status === "draft" ? ", draft" : ""}`}
                >
                  <span className={styles.lookMedia}>
                    {image && (
                      <LookPhoto
                        image={image}
                        alt=""
                        sizes="(min-width: 960px) 20vw, (min-width: 768px) 30vw, 50vw"
                      />
                    )}
                    {look.status === "draft" && (
                      <span className={styles.draft}>Draft</span>
                    )}
                  </span>
                  <span className={styles.lookCaption}>
                    {look.title} <span>· Edit</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.empty}>
          <p>
            Add photos of your work. Each Look can link to a service, so clients
            can book it straight from GlowFeed.
          </p>
          <Link href={add} className={styles.primary}>
            Add your first Look
          </Link>
        </div>
      )}
      {setup && (
        <div className={styles.footer}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => router.push(nextSetup("looks"))}
          >
            {state.status === "ready" && state.data.items.length
              ? "Continue"
              : "Skip for now"}
          </button>
        </div>
      )}
    </StudioScreen>
  );
}

type SavedImage = { id: string; accessUrl: string };

async function loadEditor(lookId: string | null, signal: AbortSignal) {
  const [look, services, worlds] = await Promise.all([
    lookId ? getMyLook(lookId, signal) : Promise.resolve(null),
    getServices(signal),
    getMemberships(signal),
  ]);
  return {
    look,
    services: services.items.filter(
      (service) => service.world.slug === FEED_WORLD,
    ),
    member: worlds.some(
      (world) => world.slug === FEED_WORLD && world.capabilities.content,
    ),
  };
}

/** Add or edit one Look: photos, title, description and linked services. */
export function LookEditor({ lookId }: { lookId: string | null }) {
  const setup = useSetupMode();
  const [state, retry] = useRemote(
    lookId ?? "new",
    (signal) => loadEditor(lookId, signal),
    "We couldn’t open this Look.",
  );
  const back = setup ? "/studio/looks?setup=1" : "/studio/looks";
  const title = lookId ? "Edit Look" : "New Look";
  // Create is in the navbar, so a new Look can be started from any screen.
  const backToOrigin = !lookId && !setup;
  const backLabel = backToOrigin ? "Back" : "Back to your Looks";

  if (state.status === "ready")
    return (
      <Editor
        {...state.data}
        back={back}
        backLabel={backLabel}
        backToOrigin={backToOrigin}
        title={title}
      />
    );
  return (
    <StudioScreen
      title={title}
      back={back}
      backLabel={backLabel}
      backToOrigin={backToOrigin}
      wide
    >
      {state.status === "loading" ? (
        <Loading label="Loading…" />
      ) : (
        <ErrorNote
          message={
            state.status === "missing"
              ? "This Look isn’t in your portfolio."
              : state.message
          }
          retry={state.status === "error" ? retry : undefined}
        />
      )}
    </StudioScreen>
  );
}

function Editor({
  look,
  services,
  member: initialMember,
  back,
  backLabel,
  backToOrigin,
  title,
}: {
  look: OwnedLook | null;
  services: Service[];
  member: boolean;
  back: string;
  backLabel: string;
  backToOrigin: boolean;
  title: string;
}) {
  const setup = useSetupMode();
  const exit = useExit();
  const task = useSubmit(true);
  const [member, setMember] = useState(initialMember);
  // Photos already on the Look, then the ones being added, in that order.
  const [saved, setSaved] = useState<SavedImage[]>(() =>
    look ? [...look.images].sort((a, b) => a.position - b.position) : [],
  );
  const photos = usePhotoUploads("portfolio");
  const count = saved.length + photos.uploads.length;
  const [caption, setCaption] = useState(look?.title ?? "");
  const [description, setDescription] = useState(look?.description ?? "");
  const [linked, setLinked] = useState<string[]>(look?.serviceIds ?? []);
  const [errors, setErrors] = useState<{
    title?: string;
    images?: string;
    description?: string;
  }>({});
  const created = useRef<string | null>(null);
  const snapshot = JSON.stringify([
    saved.map((image) => image.id),
    photos.uploads.map((upload) => upload.key),
    caption,
    description,
    linked,
  ]);
  const [baseline, setBaseline] = useState(snapshot);
  const [dropping, setDropping] = useState(false);
  const dirty = snapshot !== baseline;
  const live = look?.status === "published";
  const bookable = services.filter(
    (service) => service.isActive || linked.includes(service.id),
  );

  const clearImageError = () =>
    setErrors((current) => ({ ...current, images: undefined }));

  function add(chosen: File[]) {
    if (!chosen.length) return;
    const files = chosen.filter(isPhoto);
    const room = MAX_IMAGES - count;
    task.setError(
      files.length < chosen.length
        ? "Only photos can be added: JPG, PNG, WebP or HEIC."
        : files.length > room
          ? room
            ? `A Look holds up to ${MAX_IMAGES} photos. Added the first ${room}.`
            : `A Look holds up to ${MAX_IMAGES} photos. Remove one to add another.`
          : "",
    );
    clearImageError();
    photos.add(files.slice(0, room));
  }

  function check(publish: boolean) {
    const found: typeof errors = {};
    if (!caption.trim()) found.title = "Give this Look a title.";
    else if (caption.trim().length > 120)
      found.title = "Use 120 characters or fewer.";
    if (description.trim().length > 2000)
      found.description = "Use 2,000 characters or fewer.";
    if (photos.failed)
      found.images =
        "Some photos didn’t upload. Try them again or remove them.";
    else if (publish && !count)
      found.images = "Add at least one photo to publish.";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) document.getElementById(`look-${first}`)?.focus();
    return !first;
  }

  async function save(status: "draft" | "published") {
    if (!check(status === "published")) return;
    await task.run(
      async () => {
        const fields = {
          title: caption.trim(),
          description: description.trim() || null,
          mediaIds: [
            ...saved.map((image) => image.id),
            ...photos.uploads.flatMap(({ id }) => id ?? []),
          ],
          serviceIds: linked,
        };
        // A retry after a failed publish updates the draft made the first time.
        const existing = look?.id ?? created.current;
        if (existing) {
          await updateLook(existing, { ...fields, status });
        } else {
          const draft = await createLook({ ...fields, world: FEED_WORLD });
          created.current = draft.id;
          photos.keep();
          if (status === "published")
            await updateLook(draft.id, { status: "published" });
        }
        photos.keep();
        setBaseline(snapshot);
        exit(back);
      },
      status === "published"
        ? "We couldn’t publish this Look. Check the title and photos and try again."
        : "We couldn’t save this Look. Try again.",
    );
  }

  if (!member)
    return (
      <StudioScreen
        title={title}
        back={back}
        backLabel={backLabel}
        backToOrigin={backToOrigin}
        wide
      >
        <div className={styles.notice}>
          <strong>Join the Hair World to post Looks</strong>
          <p>Looks appear in the Hair World’s GlowFeed and on your page.</p>
          <button
            type="button"
            className={styles.primary}
            disabled={task.pending}
            onClick={() =>
              void task.run(async () => {
                await joinWorld(FEED_WORLD);
                setMember(true);
              }, "We couldn’t add the Hair World. Try again.")
            }
          >
            Join the Hair World
          </button>
        </div>
        {task.error && <ErrorNote message={task.error} />}
      </StudioScreen>
    );

  const locked = task.pending || photos.busy;
  // Beside the title on desktop, under the form on phones and in a panel.
  const buttons = (
    <>
      <button form="look-form" className={styles.primary} disabled={locked}>
        {task.pending ? "Saving…" : live ? "Save changes" : "Publish Look"}
      </button>
      <button
        type="button"
        className={styles.outline}
        disabled={locked}
        onClick={() => void save("draft")}
      >
        {live ? "Unpublish" : "Save as draft"}
      </button>
    </>
  );

  return (
    <StudioScreen
      title={title}
      back={back}
      backLabel={backLabel}
      backToOrigin={backToOrigin}
      wide
      dirty={dirty}
      titleActions={buttons}
      action={
        live && look ? (
          <Link href={`/looks/${look.publicId}`} className={styles.quiet}>
            Preview
          </Link>
        ) : undefined
      }
    >
      {/* Photos can be dropped anywhere on the form, so a near miss doesn't
          open the file in place of the page. */}
      <form
        id="look-form"
        className={styles.lookForm}
        noValidate
        onDragOver={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null))
            setDropping(false);
        }}
        onDrop={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          setDropping(false);
          if (!task.pending) add([...event.dataTransfer.files]);
        }}
        onSubmit={(event) => {
          event.preventDefault();
          void save("published");
        }}
      >
        <fieldset
          className={styles.photos}
          aria-describedby={errors.images ? "look-images-error" : undefined}
        >
          <legend className="sr-only">Photos</legend>
          <ul
            className={styles.uploads}
            data-empty={!count || undefined}
            data-dropping={dropping || undefined}
          >
            {saved.map((image, index) => (
              <li key={image.id} className={styles.upload}>
                <UploadPreview image={image} label={`Photo ${index + 1}`} />
                {index === 0 && <span className={styles.cover}>Cover</span>}
                <button
                  type="button"
                  className={styles.uploadRemove}
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() => {
                    setSaved((current) =>
                      current.filter((item) => item.id !== image.id),
                    );
                  }}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
            {photos.uploads.map((upload, index) => {
              const label = `photo ${saved.length + index + 1}`;
              return (
                <li
                  key={upload.key}
                  className={styles.upload}
                  data-state={upload.status}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
                  <img src={upload.preview} alt={`Your ${label}`} />
                  {saved.length + index === 0 && (
                    <span className={styles.cover}>Cover</span>
                  )}
                  {upload.status === "failed" ? (
                    upload.canRetry ? (
                      <button
                        type="button"
                        className={styles.uploadRetry}
                        aria-label={`Try ${label} again`}
                        onClick={() => {
                          clearImageError();
                          photos.retry(upload.key);
                        }}
                      >
                        Try again
                      </button>
                    ) : (
                      <span className={styles.uploadState}>Can’t be used</span>
                    )
                  ) : (
                    upload.status !== "ready" && (
                      <span className={styles.uploadState}>
                        {upload.status === "waiting"
                          ? "Waiting…"
                          : upload.status === "checking"
                            ? "Checking…"
                            : `${upload.progress}%`}
                        <progress
                          max={100}
                          value={upload.progress}
                          aria-label={`Uploading ${label}`}
                        />
                      </span>
                    )
                  )}
                  <button
                    type="button"
                    className={styles.uploadRemove}
                    aria-label={`Remove ${label}`}
                    onClick={() => {
                      clearImageError();
                      photos.remove(upload.key);
                    }}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              );
            })}
            {count < MAX_IMAGES && (
              <li>
                <label className={styles.uploadAdd}>
                  <PhotoIcon />
                  <strong>{count ? "Add more" : "Add photos"}</strong>
                  {!count && (
                    <>
                      <span className={styles.dropHint}>
                        Drag and drop or <u>browse</u>
                      </span>
                      <span className={styles.touchHint}>
                        Choose from your <u>photos</u>
                      </span>
                      <span className={styles.uploadCount}>
                        0/{MAX_IMAGES} photos • First photo is the cover
                      </span>
                    </>
                  )}
                  <input
                    id="look-images"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    aria-label={count ? "Add more photos" : "Add photos"}
                    onChange={(event) => {
                      const files = [...(event.currentTarget.files ?? [])];
                      event.currentTarget.value = "";
                      add(files);
                    }}
                  />
                </label>
              </li>
            )}
          </ul>
          {errors.images && (
            <small id="look-images-error" className={styles.fieldError}>
              {errors.images}
            </small>
          )}
          {[
            ...new Set(photos.uploads.flatMap(({ problem }) => problem ?? [])),
          ].map((problem) => (
            <small key={problem} className={styles.fieldError} role="alert">
              {problem}
            </small>
          ))}
          <p className={styles.fieldHint} role="status">
            {photos.busy &&
              `${photos.uploads.filter(({ status }) => status === "ready").length} of ${photos.uploads.length} photos uploaded. You can fill in the rest meanwhile.`}
          </p>
          {count > 0 && (
            <p className={styles.fieldHint}>
              {count}/{MAX_IMAGES} photos • First photo is the cover
            </p>
          )}
        </fieldset>

        <div className={styles.lookFields}>
          <Field label="Title" id="look-title" error={errors.title}>
            <input
              {...described("look-title", errors.title)}
              value={caption}
              onChange={(event) => setCaption(event.currentTarget.value)}
              placeholder="Copper swing"
              maxLength={120}
            />
          </Field>
          <Field
            label="Description (optional)"
            id="look-description"
            error={errors.description}
          >
            <textarea
              {...described("look-description", errors.description)}
              value={description}
              onChange={(event) => setDescription(event.currentTarget.value)}
              maxLength={2000}
              placeholder="Products, technique or how long it lasts"
            />
          </Field>

          <fieldset className={styles.fieldset}>
            <legend>Linked service</legend>
            {bookable.length ? (
              <div className={styles.linkedServices}>
                {bookable.map((service) => (
                  <label key={service.id} className={styles.check}>
                    <input
                      type="checkbox"
                      checked={linked.includes(service.id)}
                      disabled={
                        !service.isActive && !linked.includes(service.id)
                      }
                      onChange={(event) => {
                        const on = event.currentTarget.checked;
                        setLinked((current) =>
                          on
                            ? [...current, service.id]
                            : current.filter((item) => item !== service.id),
                        );
                      }}
                    />
                    <span>
                      {service.name}
                      {!service.isActive && " (hidden from your menu)"}
                    </span>
                    <span className={styles.linkedPrice}>
                      {formatPrice(service.priceMinor, service.currency)} ·{" "}
                      {durationLabel(service.durationMinutes)}
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className={styles.fieldHint}>
                Add services to your menu to let clients book this Look.{" "}
                <Link href={`/studio/services${setup ? "?setup=1" : ""}`}>
                  Open your menu
                </Link>
              </p>
            )}
          </fieldset>

          {task.error && (
            <div className={styles.lookError}>
              <ErrorNote message={task.error} />
            </div>
          )}
          <div className={styles.lookActions}>{buttons}</div>
        </div>
      </form>

      {look && (
        <p className={styles.note}>
          <button
            type="button"
            className={styles.quiet}
            data-tone="danger"
            disabled={task.pending}
            onClick={() =>
              void task.run(async () => {
                if (
                  !window.confirm(
                    `Remove “${look.title}” from your portfolio? It leaves GlowFeed; past appointments keep their reference.`,
                  )
                )
                  return;
                await archiveLook(look.id);
                setBaseline(snapshot);
                exit(back);
              }, "We couldn’t remove this Look. Try again.")
            }
          >
            Remove Look
          </button>
        </p>
      )}
    </StudioScreen>
  );
}

function PhotoIcon() {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 5H6a2.5 2.5 0 0 0-2.5 2.5v11A2.5 2.5 0 0 0 6 21h11a2.5 2.5 0 0 0 2.5-2.5V11M19.5 2.5v6M16.5 5.5h6M4 17l4-4 3.5 3.5 3-3 4.5 4.5" />
    </svg>
  );
}

function UploadPreview({ image, label }: { image: SavedImage; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    signedImageUrl(image.accessUrl).then(
      (value) => live && setUrl(value?.url ?? null),
      () => live && setUrl(null),
    );
    return () => {
      live = false;
    };
  }, [image.accessUrl]);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed links
    <img src={url} alt={label} />
  ) : (
    <span className="sr-only">{label}</span>
  );
}
