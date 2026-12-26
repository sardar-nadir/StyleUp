<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## StyleUp frontend design

- Use the latest linked Figma frame as the mobile design source. When an export
  is unavailable, compare against the available handoff and document which
  details are approximate. Compare the 390 × 844 render with Playwright and
  recompose the layout at larger breakpoints.
- Keep landing photo references in `src/components/landing/content.ts`. Put
  interim photos in `public/styleup/landing/` and record their replacement
  paths in the design system guide.
- Use the semantic and Beauty World tokens in `src/app/globals.css`, with
  `data-world` to apply a World's accent. Keep feature layout in CSS Modules and
  reuse `src/components/ui/` for shared controls.
- Use Outfit for headings and display type and DM Sans for body and controls. Keep
  the editorial crop logic with the feature and use Next Image for photographs.
- Keep groups, disclosures, dialog focus, form labels and keyboard operation
  native where possible. Use the existing same-origin API for current booking
  and waitlist capabilities.
- See [the design system guide](docs/design-system.md) for the page structure,
  breakpoint decisions and asset references.

## Authentication and GlowID

- Use the shared AuthShell and form controls in `src/components/auth/` for both
  account types, recovery, verification and onboarding. Keep the full-viewport
  gradient and use the dedicated local photo paths under `public/styleup/auth/`.
- Route account actions through `src/lib/styleup-api.ts` and the existing
  same-origin gateway. Show protected content after loading the verified account
  and derive permissions, GlowID and World availability from the backend.
- Keep verification and password reset tied to the backend’s email links.
  Direct expired-link and validation feedback into the existing auth forms.
