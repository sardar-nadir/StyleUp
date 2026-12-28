"use client";

import { useRef, useState, type ChangeEvent } from "react";

import { useSubmit } from "@/components/auth/auth-controls";
import {
  CENTERED,
  clampCrop,
  cropArea,
  loadPhoto,
  type Crop,
  type Photo,
} from "@/components/onboarding/photo-crop";
import { PhotoEditor } from "@/components/onboarding/photo-frame";
import type { Area } from "@/components/onboarding/profile-photo";

import { ErrorNote, StudioPhoto } from "./studio-shell";
import styles from "./studio.module.css";

/**
 * The owner's profile photo: shown in the portrait frame, chosen, framed,
 * saved or removed. An undefined `avatar` means the backend has none to offer.
 */
export function PhotoBlock<T>({
  avatar,
  name,
  upload,
  remove,
  onSaved,
}: {
  avatar: { accessUrl: string } | null | undefined;
  name: string;
  upload: (file: Blob, area: Area) => Promise<T>;
  remove: () => Promise<T>;
  onSaved: (saved: T) => void;
}) {
  const task = useSubmit(true);
  const photoInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Photo>();
  const [crop, setCrop] = useState<Crop>(CENTERED);
  const supported = avatar !== undefined;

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
          disabled={task.pending}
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
                onSaved(await upload(photo.file, cropArea(photo, crop)));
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
          accessUrl={avatar?.accessUrl}
          name={name}
          sizes="84px"
          className={styles.photo}
        />
        {supported ? (
          <div className={styles.photoActions}>
            <button
              type="button"
              className={styles.outline}
              disabled={task.pending}
              onClick={() => photoInput.current?.click()}
            >
              {avatar ? "Change photo" : "Add a photo"}
            </button>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              disabled={task.pending}
              onChange={choose}
              hidden
            />
            {avatar && (
              <button
                type="button"
                className={styles.danger}
                disabled={task.pending}
                onClick={() =>
                  void task.run(async () => {
                    onSaved(await remove());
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
