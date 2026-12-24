import { StudioPhoto } from "@/components/studio/studio-shell";

import type { PublicClient } from "./client-api";
import styles from "./glowid.module.css";

/** A client as others see them. Their photo is private, so initials stand in. */
export function PublicCard({
  client,
  heading: Heading,
}: {
  client: Omit<PublicClient, "type">;
  heading: "h1" | "h2";
}) {
  return (
    <section className={styles.glow} aria-label="Public GlowID">
      <Sparkles />
      <StudioPhoto
        name={client.displayName}
        sizes="160px"
        className={styles.portrait!}
      />
      <Heading className={styles.name}>{client.displayName}</Heading>
      <p className={styles.handle}>
        @{client.glowId}
        {client.city && ` · ${client.city}`}
      </p>
      {client.bio && <p className={styles.bio}>{client.bio}</p>}
    </section>
  );
}

/** The small stars around the portrait. */
export function Sparkles() {
  return (
    <span className={styles.sparkles} aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <svg key={i} viewBox="0 0 12 12">
          <path d="M6 0l1.1 4.9L12 6 7.1 7.1 6 12 4.9 7.1 0 6l4.9-1.1z" />
        </svg>
      ))}
    </span>
  );
}
