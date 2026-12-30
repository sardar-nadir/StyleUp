import Image from "next/image";

import { ActionButton, ActionLink } from "@/components/ui/action";
import type { AccountType } from "@/lib/styleup-api";

import { LANDING_MEDIA } from "./content";
import { useSignedIn } from "./use-signed-in";
import shared from "./landing-sections.module.css";
import styles from "./landing-audiences.module.css";

const AUDIENCES = [
  {
    id: "client",
    role: "CLIENT",
    world: "eyes",
    label: "For Clients",
    title: "Your beauty. Your journey. Your world.",
    benefits: [
      ["Find your next Look", "Browse GlowFeed for ideas you want to try."],
      [
        "Find your people",
        "Explore portfolios and find a professional who gets your style.",
      ],
      [
        "Make GlowID yours",
        "Choose a photo and Beauty Worlds that reflect your style.",
      ],
      [
        "Keep track of visits",
        "Track requests and rebook from your private visit history.",
      ],
    ],
    planned: "Saving Looks and connecting in Beauty Circles are planned.",
    join: "Join as a Client",
    preview: { app: "GlowFeed", title: "Knotless braids", detail: "Hair Look" },
  },
  {
    id: "professional",
    role: "PROFESSIONAL",
    world: "hair",
    label: "For Professionals",
    title: "Your craft. Your business. Your world.",
    benefits: [
      [
        "Showcase your work",
        "Publish photo Looks so new clients can discover your craft.",
      ],
      [
        "A portable GlowID",
        "Take your profile and portfolio with you when you move studios.",
      ],
      ["Link Looks to services", "Turn eligible Looks into real appointments."],
      [
        "Bring clients back",
        "Manage requests in Studio and help past clients rebook.",
      ],
    ],
    planned: "Collaboration through Beauty Circles is planned.",
    join: "Join as a Professional",
    preview: {
      app: "Studio",
      title: "Low taper",
      detail: "Linked service · Haircut",
    },
  },
] as const;

export function LandingAudiences({
  onJoin,
}: {
  onJoin: (role: AccountType) => void;
}) {
  const { signedIn, path } = useSignedIn();

  return (
    <section
      id="audiences"
      className={styles.section}
      aria-labelledby="audiences-heading"
    >
      <div className={`site-container ${styles.layout}`}>
        <div className={`${shared.head} ${styles.head}`} data-align="center">
          <h2 id="audiences-heading">For clients and professionals</h2>
          <p>
            Discover, create and build relationships in one connected beauty
            community.
          </p>
        </div>
        <div className={styles.cards}>
          {AUDIENCES.map(
            ({
              id,
              role,
              world,
              label,
              title,
              benefits,
              planned,
              join,
              preview,
            }) => (
              <section
                key={id}
                className={styles.card}
                data-world={world}
                aria-labelledby={`${id}-audience-heading`}
              >
                <div className={styles.art}>
                  <Image
                    className={styles.portrait}
                    src={LANDING_MEDIA.audiences[id].portrait}
                    alt=""
                    fill
                    unoptimized
                  />
                  <div className={styles.preview}>
                    <div className={styles.previewHeader}>
                      <span>{preview.app}</span>
                      <span className={styles.example}>Example</span>
                    </div>
                    <div className={styles.previewLook}>
                      <Image
                        src={LANDING_MEDIA.audiences[id].look}
                        alt=""
                        width={44}
                        height={44}
                        unoptimized
                      />
                      <div>
                        <strong>{preview.title}</strong>
                        <span>{preview.detail}</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className={styles.body}>
                  <p className={styles.label}>{label}</p>
                  <h3 id={`${id}-audience-heading`}>{title}</h3>
                  <ul className={styles.benefits} role="list">
                    {benefits.map(([benefit, description]) => (
                      <li key={benefit}>
                        <strong>{benefit}</strong> <span>{description}</span>
                      </li>
                    ))}
                  </ul>
                  <p className={styles.planned}>{planned}</p>
                  {signedIn ? (
                    <ActionLink
                      variant="signature"
                      href={id === "client" ? "/explore" : path}
                    >
                      {id === "client"
                        ? "Explore professionals"
                        : "Open your GlowID"}
                    </ActionLink>
                  ) : (
                    <ActionButton
                      variant="signature"
                      onClick={() => onJoin(role)}
                    >
                      {join}
                    </ActionButton>
                  )}
                </div>
              </section>
            ),
          )}
        </div>
      </div>
    </section>
  );
}
