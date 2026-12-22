# StyleUp frontend design system

The [landing frame](https://www.figma.com/design/1458WP5ZBhhPIg1JK8EjTL/Untitled?node-id=1-3) and supplied mobile screenshots cover the full page. The screenshots provide the visible layout because Figma MCP could not export the linked frames.

## Design and implementation

- Use the semantic and Beauty World tokens in `src/app/globals.css`. The approved light wordmark sits on the light header and the dark-surface wordmark sits in the footer. Bodoni Moda is the display face. DM Sans supports body copy and controls. Both fonts are served locally. The landing hero has its own fluid scale, while page, section, and card headings use the shared typography tokens.
- Keep Hair, Nails, Makeup, Skin, Eyes and Body in that order. Use `data-world` to apply an accent. The opening sections use a shared gradient for primary pill-shaped actions.
- The hero uses one featured World and six circular selectors. The feature rotates every five seconds when motion is allowed. It pauses for hover, focus, dialogs, or manual selection. The rotation control can pause or resume it.
- The hero passes the chosen handle to the existing account-type picker and signup forms. The landing diagram and example profile reflect the draft while browsing. The Copper Swing card leads to the example booking preview.
- Below One GlowID, follow the supplied order: GlowFeed, the gradient GlowID profile, the dark Booking timeline, FAQ, and footer. Number the Booking steps 1 to 5. A connector runs from the centre of each step number to the next and fills as the page scrolls; cards in each section share one height. The example Look actions open the sample booking and World waitlist flows. The professional action stays in the GlowID section.
- Keep the screenshot’s section order on smaller screens. From 900 px, pair the headline and handle actions with the World showcase. Place the One GlowID copy next to the diagram. Inline navigation starts at 1024 px.
- Public discovery and waitlists use the existing gateway paths. Read availability from the World capabilities returned by the API. Contact and legal destinations are pending approved links.

## Interim photographs

`LANDING_MEDIA` in `src/components/landing/content.ts` centralizes the image references. Update the affected key with the path to its local export.

| Slot                      | Key             | Interim file                        |
| ------------------------- | --------------- | ----------------------------------- |
| Hair feature and selector | `worlds.hair`   | `public/styleup/hero-hair.webp`     |
| Nails selector            | `worlds.nails`  | `public/styleup/tile-nails.webp`    |
| Makeup selector           | `worlds.makeup` | `public/styleup/tile-makeup.webp`   |
| Copper Swing              | `copperSwing`   | `public/styleup/hero-hair.webp`     |
| One GlowID avatar         | `glowAvatar`    | `public/styleup/step-discover.webp` |

## Authentication and GlowID

Phase 02 uses the same Bodoni Moda display and DM Sans form typography as the
landing page. `AuthShell` applies one full-viewport background to registration,
sign-in, verification, recovery, and onboarding. It draws on the existing
landing gradients for lavender, cool grey, rose and warm cream. The registration
and sign-in layouts have a compact mobile photo panel and a desktop split at
768 px. Recovery and verification use a centered form.

Figma denied access to the supplied authentication frame `109:6225`. The exact
gradient values, images, crops and frame dimensions remain unverified. Replace
the interim Client photograph at `public/styleup/auth/client.webp` and the
interim Professional photograph at `public/styleup/auth/professional.webp`
when exports are available.

Both signup variants use a shared, editable GlowID field with a fixed @ prefix, debounced availability, and inline feedback. The backend claims the validated handle during signup and verifies email using a link. Setup
collects an optional Client city or Professional business location, followed by
supported World memberships or explicit waitlist choices. The account area
shows the assigned GlowID and the API’s Professional readiness checklist.
The MVP account and media APIs do not attach profile photos, persist separate
Client World preferences, or geocode coordinates to an address.
