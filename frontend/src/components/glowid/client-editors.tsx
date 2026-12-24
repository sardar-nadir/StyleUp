"use client";

import { useState } from "react";

import { useSubmit } from "@/components/auth/auth-controls";
import { WORLDS } from "@/components/landing/content";
import { PhotoBlock } from "@/components/studio/photo-block";
import {
  described,
  ErrorNote,
  Field,
  StudioScreen,
  useExit,
} from "@/components/studio/studio-shell";
import studio from "@/components/studio/studio.module.css";

import {
  updateClient,
  uploadClientPhoto,
  type ClientProfile,
} from "./client-api";
import styles from "./glowid.module.css";

type EditorProps = {
  profile: ClientProfile;
  onProfile: (profile: ClientProfile) => void;
};

const BIO_MAX = 500;

/** Photo, name, bio and area. */
export function EditProfile({ profile, onProfile }: EditorProps) {
  const task = useSubmit(true);
  const exit = useExit();
  const [name, setName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [city, setCity] = useState(profile.city ?? "");
  const [nameError, setNameError] = useState("");
  const dirty =
    name.trim() !== profile.displayName ||
    bio.trim() !== (profile.bio ?? "") ||
    city.trim() !== (profile.city ?? "");

  return (
    <StudioScreen title="Edit profile" dirty={dirty}>
      <div className={styles.photoBlock}>
        <PhotoBlock
          avatar={profile.avatar}
          name={profile.displayName}
          upload={uploadClientPhoto}
          remove={() => updateClient({ avatarMediaId: null })}
          onSaved={onProfile}
        />
        <p className={studio.fieldHint}>Only you can see your photo.</p>
      </div>
      <form
        className={studio.form}
        noValidate
        onSubmit={(event) =>
          task.submit(
            event,
            async () => {
              if (!name.trim()) {
                setNameError("Enter your name.");
                document.getElementById("profile-name")?.focus();
                return;
              }
              onProfile(
                await updateClient({
                  displayName: name.trim(),
                  bio: bio.trim() || null,
                  city: city.trim() || null,
                }),
              );
              exit("/glowid");
            },
            "We couldn’t save your profile. Try again.",
          )
        }
      >
        <Field label="Name" id="profile-name" error={nameError}>
          <input
            {...described("profile-name", nameError)}
            value={name}
            onChange={(event) => {
              setName(event.currentTarget.value);
              setNameError("");
            }}
            autoComplete="name"
            maxLength={80}
            required
          />
        </Field>
        <Field
          label="Bio"
          id="profile-bio"
          hint={`${bio.trim().length} of ${BIO_MAX} characters.`}
        >
          <textarea
            {...described("profile-bio", undefined, "hint")}
            value={bio}
            onChange={(event) => setBio(event.currentTarget.value)}
            maxLength={BIO_MAX}
          />
        </Field>
        <Field
          label="Area"
          id="profile-city"
          hint="Your neighborhood or city. No street address needed."
        >
          <input
            {...described("profile-city", undefined, "hint")}
            value={city}
            onChange={(event) => setCity(event.currentTarget.value)}
            autoComplete="address-level2"
            maxLength={80}
          />
        </Field>
        {task.error && <ErrorNote message={task.error} />}
        <button
          type="submit"
          className={studio.primary}
          disabled={task.pending || !dirty}
        >
          {task.pending ? "Saving…" : "Save profile"}
        </button>
      </form>
    </StudioScreen>
  );
}

export function EditWorlds({ profile, onProfile }: EditorProps) {
  const task = useSubmit(true);
  const exit = useExit();
  const [worlds, setWorlds] = useState(profile.worlds);
  const dirty =
    worlds.length !== profile.worlds.length ||
    worlds.some((slug) => !profile.worlds.includes(slug));
  return (
    <StudioScreen
      title="Your Beauty Worlds"
      lede="Only you can see these."
      dirty={dirty}
    >
      <form
        className={studio.form}
        onSubmit={(event) =>
          task.submit(
            event,
            async () => {
              onProfile(await updateClient({ worlds }));
              exit("/glowid");
            },
            "We couldn’t save your Beauty Worlds. Try again.",
          )
        }
      >
        <fieldset className={studio.fieldset}>
          <legend className="sr-only">Beauty Worlds</legend>
          <div className={studio.chips}>
            {WORLDS.map(({ slug, name }) => (
              <label key={slug} className={studio.chip}>
                <input
                  type="checkbox"
                  checked={worlds.includes(slug)}
                  onChange={(event) => {
                    const on = event.currentTarget.checked;
                    setWorlds((value) =>
                      on
                        ? [...value, slug]
                        : value.filter((item) => item !== slug),
                    );
                  }}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        {task.error && <ErrorNote message={task.error} />}
        <button
          type="submit"
          className={studio.primary}
          disabled={task.pending || !dirty}
        >
          {task.pending ? "Saving…" : "Save Beauty Worlds"}
        </button>
      </form>
    </StudioScreen>
  );
}

/** Whether the link and QR code open for other people. */
export function Visibility({ profile, onProfile }: EditorProps) {
  const task = useSubmit(true);
  return (
    <div className={studio.notice}>
      <strong>
        {profile.isPublic
          ? "Your profile is public"
          : "Your profile is private"}
      </strong>
      <p>
        {profile.isPublic
          ? "Anyone with your link or QR code sees your name, GlowID, bio and area."
          : "Your link and QR code don’t open for anyone."}{" "}
        Your photo, email, Worlds and visits are never shown.
      </p>
      <button
        type="button"
        className={studio.outline}
        disabled={task.pending}
        onClick={() =>
          void task.run(async () => {
            onProfile(await updateClient({ isPublic: !profile.isPublic }));
          }, "We couldn’t change this. Try again.")
        }
      >
        {task.pending
          ? "Saving…"
          : profile.isPublic
            ? "Make it private"
            : "Make it public"}
      </button>
      {task.error && (
        <p className={studio.fieldError} role="alert">
          {task.error}
        </p>
      )}
    </div>
  );
}
