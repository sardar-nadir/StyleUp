import type { Metadata } from "next";

import { LegalPage } from "@/components/landing/legal-page";
import {
  TERMS_INTRODUCTION,
  TERMS_SECTIONS,
} from "@/components/landing/terms-of-service-content";
import { siteOrigin } from "@/config/site";

export const metadata: Metadata = {
  title: "Terms of Service | StyleUp",
  description:
    "The terms for using StyleUp, including accounts, professional profiles, community content and appointment booking.",
  alternates: { canonical: new URL("/terms", siteOrigin) },
  // The supplied terms still have legal details to confirm before publication.
  robots: { index: false, follow: true },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      tagline="Connecting Beauty. Empowering Individuals. Creating Opportunities."
      effectiveDate="2026-12-29"
      introduction={TERMS_INTRODUCTION}
      sections={TERMS_SECTIONS}
    />
  );
}
