"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { ActionButton } from "@/components/ui/action";
import { signupHref } from "@/lib/glow-id";

import {
  BRAND_SLOGAN,
  FAQ,
  FOOTER_LINKS,
  LANDING_MEDIA,
  SECTION_LINKS,
  WORLDS,
  type World,
} from "./content";
import { LandingDialog } from "./landing-dialog";
import type { AccountType } from "@/lib/styleup-api";
import { Booking, GlowFeed, GlowID } from "./landing-previews";
import { LandingHero, GlowIDConnection } from "./landing-hero";
import styles from "./landing-page.module.css";

function Header({ open }: { open: (action: "sign-in" | "register") => void }) {
  const menu = useRef<HTMLElement>(null);

  return (
    <header className={styles.header}>
      <div className={`site-container ${styles.headerInner}`}>
        <a
          href="#top"
          className={styles.headerLogo}
          aria-label="StyleUp, top of page"
        >
          <Image
            src={LANDING_MEDIA.wordmark}
            alt=""
            width={128}
            height={43}
            loading="eager"
          />
        </a>
        <button
          type="button"
          className={styles.menuButton}
          popoverTarget="mobile-menu"
        >
          Menu <Image src={LANDING_MEDIA.menu} alt="" width={16} height={16} />
        </button>
        <nav
          ref={menu}
          id="mobile-menu"
          popover="auto"
          className={styles.mobileMenu}
          aria-label="Main"
        >
          {SECTION_LINKS.map(({ label, href }) => (
            <a
              key={href}
              href={href}
              onClick={() => menu.current?.hidePopover()}
            >
              {label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => {
              menu.current?.hidePopover();
              open("sign-in");
            }}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              menu.current?.hidePopover();
              open("register");
            }}
          >
            Join StyleUp
          </button>
        </nav>
        <nav className={styles.desktopNav} aria-label="Main">
          {SECTION_LINKS.map(({ label, href }) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
          <button type="button" onClick={() => open("sign-in")}>
            Sign in
          </button>
          <ActionButton
            variant="ink"
            className={styles.navAction}
            onClick={() => open("register")}
          >
            Join StyleUp
          </ActionButton>
        </nav>
      </div>
    </header>
  );
}

function Questions() {
  return (
    <section id="faq" className={styles.faq} aria-labelledby="faq-heading">
      <div className={`site-container ${styles.faqLayout}`}>
        <div id="about">
          <h2 id="faq-heading">Questions, answered.</h2>
        </div>
        <div className={styles.faqItems}>
          {FAQ.map(({ question, answer }) => (
            <details name="styleup-faq" key={question}>
              <summary>
                {question}
                <span aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className={styles.footer} data-dark>
      <div className={`site-container ${styles.footerLayout}`}>
        <div className={styles.footerBrand}>
          <Image
            src={LANDING_MEDIA.footerWordmark}
            alt="StyleUp"
            width={350}
            height={117}
            loading="eager"
          />
          <p>{BRAND_SLOGAN}</p>
        </div>
        <div className={styles.footerLinks}>
          <nav aria-label="Footer">
            {FOOTER_LINKS.map(({ label, href }) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
            {[
              "Contact",
              "Privacy Policy",
              "Terms of Service",
              "Cookie Policy",
            ].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </nav>
          <p>[Contact, legal pages and social links to be added]</p>
        </div>
        <div className={styles.footerBase}>
          <small>© 2026 StyleUp</small>
          <a href="#top">Back to top ↑</a>
        </div>
      </div>
    </footer>
  );
}

/** The public landing page, with shared registration and World entry points. */
export function LandingPage() {
  const router = useRouter();
  const [world, setWorld] = useState<World | null>(null);
  const [handle, setHandle] = useState("");
  const [bookingOpen, setBookingOpen] = useState(false);

  function openBooking() {
    setBookingOpen(true);
    window.location.hash = "booking-preview";
    document.getElementById("booking-preview")?.scrollIntoView();
    document
      .getElementById("booking-preview-trigger")
      ?.focus({ preventScroll: true });
  }

  const register = (role: AccountType) =>
    router.push(`/signup?role=${role.toLowerCase()}`);

  function openHeaderAction(next: "sign-in" | "register") {
    router.push(next === "sign-in" ? "/login" : "/signup");
  }

  return (
    <div id="top" className={styles.landing}>
      <a className={styles.skipLink} href="#main-content">
        Skip to content
      </a>
      <Header open={openHeaderAction} />
      <main id="main-content">
        <LandingHero
          handle={handle}
          onHandle={setHandle}
          onWorld={setWorld}
          onRequestGlowId={() => router.push(signupHref(handle))}
          dialogOpen={world !== null}
        />
        <GlowIDConnection handle={handle} onAvailability={openBooking} />
        <GlowFeed
          onBooking={openBooking}
          onWaitlist={() => setWorld(WORLDS[1])}
        />
        <GlowID
          handle={handle}
          onRegister={() => router.push(signupHref(handle))}
          onProfessional={() => register("PROFESSIONAL")}
        />
        <Booking
          open={bookingOpen}
          onOpen={setBookingOpen}
          onExploreHair={() => setWorld(WORLDS[0])}
        />
        <Questions />
      </main>
      <Footer />
      {world && <LandingDialog world={world} onClose={() => setWorld(null)} />}
    </div>
  );
}
