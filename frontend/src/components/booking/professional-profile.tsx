"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";

import { Loading } from "@/components/ui/loading";
import {
  formatPrice,
  type LookImage,
  type PublicLook,
} from "@/components/glowfeed/feed-api";
import { LookPhoto } from "@/components/glowfeed/feed-media";
import look from "@/components/glowfeed/glowfeed.module.css";
import { MemberPage } from "@/components/glowfeed/glowfeed-header";
import { ShareButton } from "@/components/glowfeed/share-button";
import { StudioPhoto } from "@/components/studio/studio-shell";

import { fitName } from "@/lib/fit-name";

import {
  getProfessional,
  getProfessionalPreview,
  type Professional,
} from "./booking-api";
import {
  ElsewhereLink,
  ErrorBox,
  GlowFeedBack,
  PageBack,
  useRemote,
} from "./booking-shared";
import { formatInZone } from "./booking-time";
import styles from "./booking.module.css";

const TABS = ["Portfolio", "Services", "About"] as const;
type Tab = (typeof TABS)[number];

function cover(look: PublicLook) {
  return [...look.images].sort((a, b) => a.position - b.position)[0];
}

/**
 * A professional's public profile: their work, their menu, and a way to book.
 * With `preview`, the signed-in owner's own page, shown even while hidden.
 */
export function ProfessionalProfile(props: ProfileProps) {
  return (
    <MemberPage className={look.page} guestHeader>
      <LoadedProfile {...props} />
    </MemberPage>
  );
}

type ProfileProps = {
  identifier: string;
  preview?: boolean;
  /** Leaves "View as public" when opened from the owner's GlowID page. */
  onExit?: () => void;
};

function LoadedProfile({ identifier, preview = false, onExit }: ProfileProps) {
  const [state, retry] = useRemote(
    preview ? "preview" : identifier,
    (signal) =>
      preview
        ? getProfessionalPreview(signal)
        : getProfessional(identifier, signal),
    "We couldn’t load this profile.",
  );

  if (state.status === "loading")
    return (
      <main className={styles.profile} aria-busy="true">
        <ProfileTop preview={preview} onExit={onExit} />
        <div className={styles.profilePhoto} />
        <div className={styles.profileBody}>
          <Loading label="Loading the profile…" />
        </div>
      </main>
    );
  if (state.status === "missing")
    return (
      <main className={styles.unavailable}>
        <h1>This profile isn’t available</h1>
        <p>The professional may have paused or renamed their profile.</p>
        <ElsewhereLink />
      </main>
    );
  if (state.status === "error")
    return (
      <main className={styles.unavailable}>
        <ErrorBox message={state.message} retry={retry} />
      </main>
    );
  return <Profile pro={state.data} preview={preview} onExit={onExit} />;
}

/** The way back. Visitors have none, so their photo starts the page. */
function ProfileTop({ preview, onExit }: Omit<ProfileProps, "identifier">) {
  return (
    <div className={styles.profileTop}>
      {onExit ? (
        <button type="button" className={styles.exitView} onClick={onExit}>
          Exit public view
        </button>
      ) : preview ? (
        <PageBack href="/studio/public" label="Public profile" />
      ) : (
        <GlowFeedBack />
      )}
    </div>
  );
}

export function Profile({
  pro,
  preview = false,
  onExit,
}: {
  pro: Professional;
  preview?: boolean;
  onExit?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("Portfolio");
  const id = useId();
  const latest = pro.portfolio.items[0];
  // Their own photo first, then the cover of their latest Look.
  const avatar: LookImage | undefined = pro.avatar
    ? {
        id: "avatar",
        position: 0,
        width: null,
        height: null,
        contentType: "image/jpeg",
        accessUrl: pro.avatar.accessUrl,
      }
    : undefined;
  const photo = avatar ?? (latest && cover(latest));
  const primary =
    pro.locations.find((location) => location.isPrimary) ?? pro.locations[0];
  const world = pro.worlds.find((item) => item.bookingEnabled) ?? pro.worlds[0];
  const where = [pro.businessName, primary?.city].filter(Boolean).join(", ");
  const bookable =
    pro.booking.ready && pro.services.some((s) => s.booking.eligible);

  return (
    <main className={styles.profile}>
      <ProfileTop preview={preview} onExit={onExit} />
      <div className={styles.profilePhoto} data-avatar={!!avatar || undefined}>
        {photo ? (
          <LookPhoto
            image={photo}
            alt={
              avatar || !latest
                ? `${pro.displayName}’s photo`
                : `${latest.title}, by ${pro.displayName}`
            }
            sizes="(min-width: 960px) 480px, 120px"
            eager
          />
        ) : (
          <StudioPhoto
            name={pro.displayName}
            sizes="120px"
            className={styles.profileInitials!}
          />
        )}
      </div>
      <div className={styles.profileBody}>
        <div className={styles.profileIntro}>
          <h1 className={styles.profileName} style={fitName(pro.displayName)}>
            {pro.displayName}
          </h1>
          <p className={styles.profileMeta}>
            @{pro.glowId}
            {world && <span className={styles.profileWorld}>{world.name}</span>}
          </p>
        </div>
        <div>
          {pro.bio && (
            <div className={styles.profileFacts}>
              <p>{pro.bio}</p>
            </div>
          )}
          {where && <p className={styles.profileWhere}>{where}</p>}
        </div>

        {preview && !pro.preview?.isPublic && (
          <p className={styles.warning}>
            Preview. Your page is hidden, so only you can see it.{" "}
            <Link href="/studio/public">Publish it in Public profile</Link>
          </p>
        )}

        <div className={styles.profileActions}>
          {bookable ? (
            <Link href={`/book/${pro.slug}`} className={styles.primary}>
              Book {pro.displayName}
            </Link>
          ) : (
            <span className={styles.primary} aria-disabled="true">
              {preview && !pro.preview?.isPublic
                ? "Booking opens once your page is live"
                : "Booking isn’t open yet"}
            </span>
          )}
          {!(preview && !pro.preview?.isPublic) && (
            <ShareButton
              title={pro.displayName}
              url={pro.shareUrl}
              label="Share"
              className={styles.outline}
            />
          )}
        </div>

        <div className={styles.profileTabs} role="tablist" aria-label="Profile">
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              id={`${id}-${name}`}
              aria-controls={`${id}-${name}-panel`}
              aria-selected={tab === name}
              tabIndex={tab === name ? 0 : -1}
              className={styles.profileTab}
              onClick={() => setTab(name)}
              onKeyDown={(event) => {
                const i = TABS.indexOf(name);
                const next =
                  event.key === "ArrowRight"
                    ? TABS[(i + 1) % TABS.length]
                    : event.key === "ArrowLeft"
                      ? TABS[(i + TABS.length - 1) % TABS.length]
                      : undefined;
                if (!next) return;
                event.preventDefault();
                setTab(next);
                document.getElementById(`${id}-${next}`)?.focus();
              }}
            >
              {name}
            </button>
          ))}
        </div>

        <section
          role="tabpanel"
          id={`${id}-${tab}-panel`}
          aria-labelledby={`${id}-${tab}`}
          className={styles.profilePanel}
        >
          {tab === "Portfolio" &&
            (pro.portfolio.items.length ? (
              <ul className={styles.portfolio}>
                {pro.portfolio.items.map((look) => {
                  const image = cover(look);
                  return (
                    <li key={look.publicId}>
                      <PreviewLink
                        href={`/looks/${look.publicId}`}
                        preview={preview}
                      >
                        <span className={styles.portfolioMedia}>
                          {image && (
                            <LookPhoto
                              image={image}
                              alt=""
                              sizes="(min-width: 960px) 20vw, 45vw"
                            />
                          )}
                        </span>
                        <span className={styles.portfolioTitle}>
                          {look.title}
                        </span>
                      </PreviewLink>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.empty}>No Looks published yet.</p>
            ))}

          {tab === "Services" &&
            (pro.services.length ? (
              <ul className={styles.serviceList}>
                {pro.services.map((service) => (
                  <li key={service.id}>
                    <span className={styles.menuName}>{service.name}</span>
                    <span className={styles.menuPrice}>
                      {formatPrice(service.priceMinor, service.currency)}
                    </span>
                    {service.description && (
                      <span className={styles.menuText}>
                        {service.description}
                      </span>
                    )}
                    <span className={styles.menuDuration}>
                      {service.durationMinutes} min
                      {service.booking.nextAvailableAt &&
                        ` · Next opening ${formatInZone(pro.timezone, service.booking.nextAvailableAt, { weekday: "short", hour: "2-digit", minute: "2-digit" })}`}
                    </span>
                    {service.booking.eligible ? (
                      <Link
                        className={styles.serviceBook}
                        href={`/book/${pro.slug}?service=${service.id}&step=time`}
                        aria-label={`Book ${service.name}`}
                      >
                        Book
                      </Link>
                    ) : (
                      <span className={styles.serviceOff}>
                        Not bookable now
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>No services listed yet.</p>
            ))}

          {tab === "About" && !pro.locations.length && !pro.websiteUrl && (
            <p className={styles.empty}>No location or website yet.</p>
          )}
          {tab === "About" && (
            <dl className={styles.about}>
              {pro.locations.length > 0 && (
                <>
                  <dt>Where</dt>
                  {pro.locations.map((location) => (
                    <dd key={location.id}>
                      {[
                        location.label,
                        location.addressLine1,
                        location.city,
                        location.region,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </dd>
                  ))}
                </>
              )}
              {pro.websiteUrl && (
                <>
                  <dt>Website</dt>
                  <dd>
                    <a
                      href={pro.websiteUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {pro.websiteUrl.replace(/^https:\/\//, "")}
                    </a>
                  </dd>
                </>
              )}
            </dl>
          )}
        </section>
      </div>
    </main>
  );
}

/** Public Look pages stay closed while the profile is hidden, so a preview shows them unlinked. */
function PreviewLink({
  href,
  preview,
  children,
}: {
  href: string;
  preview: boolean;
  children: ReactNode;
}) {
  return preview ? (
    <span>{children}</span>
  ) : (
    <Link href={href}>{children}</Link>
  );
}
