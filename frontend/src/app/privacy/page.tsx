import type { Metadata } from "next";

import { LegalPage } from "@/components/landing/legal-page";
import {
  POLICY_INTRODUCTION,
  POLICY_SECTIONS,
} from "@/components/landing/privacy-policy-content";
import { siteOrigin } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy | StyleUp",
  description:
    "How StyleUp collects, uses, stores and shares personal information, and how to contact us about your privacy.",
  alternates: { canonical: new URL("/privacy", siteOrigin) },
  // The supplied policy still has legal details to confirm before publication.
  robots: { index: false, follow: true },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      tagline="Your Beauty World, Connected. Your Privacy, Respected."
      effectiveDate="2026-12-29"
      introduction={POLICY_INTRODUCTION}
      sections={POLICY_SECTIONS}
    />
  );
}
