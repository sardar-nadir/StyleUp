# StyleUp frontend design system

The [landing frame](https://www.figma.com/design/1458WP5ZBhhPIg1JK8EjTL/Untitled?node-id=1-3) and supplied mobile screenshots cover the full page. The screenshots provide the visible layout because Figma MCP could not export the linked frames.

## Design and implementation

- Use the semantic and Beauty World tokens in `src/app/globals.css`. The header and footer use the light-surface wordmark and the full-screen menu uses the dark-surface one. Outfit is the display face for headings across the site. DM Sans supports body copy and controls. Both fonts are served locally. The landing hero has its own fluid scale, while page, section, and card headings use the shared typography tokens.
- Keep Hair, Nails, Makeup, Skin, Eyes and Body in that order. Use `data-world` to apply a World's tokens. Each World has a deep tone (`--world-*`) for text on white and a vivid tone (`--world-*-vivid`) for fills, dots and colour fields, with `--world-on` as the text colour that passes WCAG AA on the vivid tone. The page canvas is pure white.
- The landing page tells one story, and each section has its own visual so nothing repeats:
  1. Hero: exactly one screen tall (100svh) on every device, with type that follows screen height as well as width, on the soft World glow under the clear header. The six-dot mark is drawn large, each dot solid in its World colour, floating; the headline and text are ink, the handle field is outlined in Eyes violet, and Request Your GlowID uses the StyleUp signature gradient above Join as a Professional. The handle typed here flows into signup and the example GlowID profile.
  2. Six Worlds: one full-bleed sticky colour field that changes World as the page scrolls. Each World's photos wipe in from the right as its name and details move sideways. Scrolling back reverses the transition. Its action explores Hair or joins the chosen World's waitlist.
  3. GlowFeed: a phone switching between Looks and GlowClips.
  4. Booking: a photo-led example request card on Hair blue, its professional view, and five numbered steps tinted in their World, each number solid. A connector runs from the centre of each step number to the next; the step cards share one height. On screens tall enough to show the whole section (900 px wide and up), the section locks in place and the next 160svh of scrolling draws the line step by step, lighting each number as it is reached; elsewhere the line fills as the steps pass. With reduced motion nothing locks and every line is drawn.
  5. From a Look to the chair: one Hair example followed from the Look to the professional, the request and the next visit. On phones the four steps swipe one full-width card at a time, with a dot for each step.
  6. Clients and professionals: the navbar links and toggle open the same role views. Each role gets its own full-width view with an editorial portrait, a labeled product example and a signup action. The portrait sits beside the copy on wider screens and between the headline and benefits on phones. The section grows if the type or content needs more room. The portraits can be replaced at `public/styleup/landing/audience-client.webp` and `public/styleup/landing/audience-professional.webp`.
  7. Create: a composer that picks a photo, a type, a World and a linked service, then publishes. Client and professional cards sit beside it.
  8. GlowID: the dark panel with the handle field and an example profile that switches between client and professional. The handle and the chosen type carry into signup. Both homepage handle fields share signup's availability check: a taken or invalid handle is refused there with suggestions, and only a free one (or none) goes on.
  9. Beauty Circles: two people Glow each other into a Circle, followed by example Circles. Glow, GlowBack and Circle play once when the section comes into view; the photos and names never move, and with reduced motion the finished picture shows at once. The example Circles use the same swipe row and dots as "From a Look to the chair": one whole card per swipe on phones, two by two on tablets, four across from 1100px.
  10. FAQ: colour-coded question cards that fill with their World when open.
  11. Founding community: "Help shape what opens next." on the World blend, leading to the one registration, then the footer. The blend is six soft, blurred, slowly drifting lights on deep indigo (#1e1650) with a fine grain against banding; the darker Worlds light the centre and the lighter ones stay at the edges, so white text keeps WCAG AA contrast.
- About (`/about`): the founder's words ("Built from Behind the Chair") in the display face at its regular weight, white on a solid Eyes violet panel, under the bold heading. Then StyleUp's scope in the founder's brief wording: "One ecosystem. Six Beauty World communities. Five experiences. One GlowID." beside a diagram of the six Worlds joined to each other and to one GlowID; the five experiences (GlowFeed, Explore, Create, Booking, GlowID) as World-tinted rows, each with what works today or "Later"; content creation with photo Looks now and GlowClips, Snips, client posts and MoodBoards later; the six World communities as solid tiles; then the founding community and the footer. It shares the landing header, whose links point at `/#section`, so they scroll on the landing page and navigate from elsewhere.
- Contact (`/contact`): five solid topic cards, one per kind of message, each in a World accent with white type (An idea: Eyes, A problem: Makeup, A question: Hair, Working together: Skin, Kind words: Nails). Five across on wide screens, two columns on tablets, a list on phones. Choosing one folds the cards into a row of pills, so the topic can still change, and opens a note panel in that colour: the topic's own prompt, a white writing area, optional "I'm" chips (client, beauty professional, just curious) and an "I'd like a reply" switch that shows Email and an optional Name. On wide screens the options sit beside the writing area. Messages go to one inbox set on the backend (`CONTACT_INBOX_EMAIL`); until it is set the page says messages cannot be delivered yet and keeps what was written. Below it, "Who we're listening to" (the founder's words on listening to professionals and clients) has three text-only cards on World tints (no photos): clients, beauty professionals, and salons, brands and press, each with a World-coloured heading, a short "for example" list marked with World dots, and a button that opens the note with the right topic (and role) chosen. Then "Quick answers": four questions from the landing FAQ in the same accordion, with a link to the full FAQ.
- Lead paragraphs use `--color-body` (#2e2e37) at 18px, darker than `--color-muted`, which is kept for small meta text. Section headings wrap to two lines at most on desktop.
- Colour: the Six Worlds field and the founding community ("Help shape what opens next.") are full-bleed colour. Every other section, the footer included, is pure white (the hero sits on the page's soft glow), and colour sits on solid objects instead: GlowFeed on an Eyes violet stage with a Hair-blue example, Create on Makeup coral, the dark GlowID panel, Circles with one World colour per card, Booking on a Hair-blue card beside World-tinted steps, and FAQ questions in a World tint that turns solid when open. White text sits on `--world-accent`; do not put white cards straight on the white page. White sections use half the vertical padding, since there is no colour edge between them.
- Headings on white are ink (black), with no World shade. World names on the Six Worlds field and FAQ questions on their tint take the deep shade of their colour (`--world-*-shade`): 3:1 or more on the vivid, 10:1 or more on the tint. Body text stays ink or white. Section headings keep their source casing, in title case with minor words lowercase.
- The landing, About and Contact pages share the app canvas's soft World glow at the top of the page (on `.landing`, held in pixels so it lights only the first screen); the hero is transparent over it.
- Every header shares one frame, set in `globals.css` and lined up with the 1240 px page width: `--site-bar` (64 px tall, 72 px from 1024 px), `--site-bar-width` (side margins) and `--site-logo` (108 px wide, 116 px from 1024 px). The public site, the app and the sign-in pages all use it, so the wordmark and the ways in stay put between pages.
- The header is a full-width bar, not a pill: ink text, clear over the hero, hidden while scrolling down, and back as frosted white when scrolling up. Below 1024 px its links move to a full-screen menu on the World blend.
- The page has no visible scrollbar at any size.
- For someone signed in (`useSignedIn`), the landing, About and Contact header shows the same photo-and-name menu as the app (`account-menu.tsx`) in place of Sign in and Join StyleUp. Below 1024 px it shows "Your GlowID", with Sign out in the full-screen menu. Signing out there keeps the page open. The hero and closing offer Open GlowFeed and Your GlowID, and the GlowID section links to their page, instead of asking them to register. The hero swap takes the same room, so nothing moves.
- Motion is one orchestrated moment per section and starts when the section is on screen. Movement uses `translate`, `scale`, `opacity` and `clip-path` rather than layout properties, with the longer easing tokens set on `.landing`. Section headings and lead visuals settle in with the scroll (`animation-timeline: view()`); browsers without it show them in place. Use `overflow: clip`, not `hidden`, on section wrappers, or those animations stop. With reduced motion, every section shows its finished state and nothing cycles.
- The booking card and audience product previews carry an "Example" tag. Label sample people, prices and times visibly. Nothing shows invented follower counts or activity. Write "Request Your GlowID", never "Claim", because a handle is only saved when an account is created. Describe Hair booking as a pilot planned in Brooklyn until a live pilot is approved. Say plainly that GlowClips, Snips, Glow, Circles, client posts, MoodBoards, shopping, rescheduling, walk-ins and feedback come later.
- The landing page has no Explore section; Explore is search, at `/explore`, and the header and bottom tabs link to it. "Explore Hair" on the landing page opens it filtered to Hair; the other Worlds open their waitlist dialog.
- Glow a Look to appreciate it, or a profile to follow it. When the other person GlowBacks, the two are in each other's Circle; a named Circle still needs its own invitation. The steps are always Glow, GlowBack, Circle.
- Inline navigation starts at 1024 px. Public discovery and waitlists use the existing gateway paths. Read availability from the World capabilities returned by the API. The footer links to Contact, the Privacy Policy and the Terms of Service. Both legal pages share the About and Contact layouts, with a collapsible contents list on mobile and a sticky one on desktop.

## Loading

Use `Loading` (`src/components/ui/loading.tsx`) for every wait longer than a
button press. It is the six-dot arc of the mark, each World's dot lifting in
turn; `screen` fills the page on the app canvas, otherwise it sits in its
section. All loaders share one clock, so consecutive steps read as one wait:
give them the same label. After six seconds it explains that StyleUp may be
waking up. With reduced motion the arc stays still. GlowFeed keeps photo-shaped
placeholders in the World tints.

A signed-in account is remembered in memory for the tab (`knownAccount`) and
rechecked in the background, so moving between screens never waits for the
session. Sign out with `signOut()`, which clears it.

Main screens (GlowFeed, Explore, bookings, appointments, both GlowID pages,
haircuts, the menu and Looks lists) also keep their last copy in memory for the
tab (`src/lib/page-cache.ts`), for up to 30 minutes. Coming back shows it at
once and refreshes it quietly. Leaving midway lets a load finish, and coming
back joins it (`loadPage`). The appointment and booking tabs also load the tabs
beside the open one, so switching never shows the loader again. Any saved change, signing out or another account
empties it, and nothing is written to the device. Forms always load afresh, so
nobody edits an old copy. Links to your own GlowID use `ownGlowIdPath`, because
`/glowid` first has to look up whose page to open.

## GlowFeed

`/glowfeed` is the app's home: the onboarding welcome and the client GlowID
link to it. It reads `GET /api/v1/feed?world=hair` (the MVP feed is Hair only),
newest first, 12 per page with infinite scroll. Cards sit straight on the page,
one per row on phones, two from 720px and three from 1200px: a 8:5 photo with its World badge, the
professional's photo or initial beside the Look title, @GlowID and time zone,
then the date (solid World colour) with its times scrolling beside it, and Book
with See more.

The shape is `THUMBNAIL` in `feed-media.tsx`; a tall photo shows a little above
its middle.
Bookable cards offer seven dates starting today and a horizontal row of up to
eight local appointment times. Choosing a time highlights it on the card. Book opens the
Look’s booking flow with that selection, through sign-in for guests. See more
opens the full time list for the selected date. Cards with multiple services
preview the one with the next opening.
Look photos are private R2 objects: each card asks
`/api/v1/media/{id}` for a short-lived signed link only when it nears the
screen, and links are reused until they near expiry, since each one is charged
to the media budget. A photo that has loaded is kept in memory
(`lib/kept-photos.ts`) and put back at once, without a fade, on every page that
shows it. Storage's `no-store` stays as it is: nothing is written to disk, a
photo is kept for at most 30 minutes, and signing out forgets them all. Show
private photos with `KeptPhoto` or `LookPhoto`, never a plain image.

`/looks/{publicId}` shows a Look: the rounded photo (swipe between photos;
sticky beside the details from 960px), "Hair World", the title, the
professional as one link with their photo or initials, then the booking card
and an outlined Share this Look. "Book this Look" books on the same page: the
card turns into the times, the review and "Request sent" while the Look stays
on screen. With several services the card offers a choice first.

The intro names Hair and the five Worlds still to open. Tapping one joins its
waitlist in one tap (again to leave). Guests join waitlists by email from the
landing page's World dialog.

Until Hair professionals publish, and after the last real page, GlowFeed shows
eight Hair picks from `src/components/glowfeed/hair-picks.ts` (photos in
`public/styleup/glowfeed/`), each with a page at `/glowfeed/picks/{slug}`.
Picks name no professional, price or opening and say they are picked by
StyleUp. Only Hair photos are used.

Real Look photos need `NEXT_PUBLIC_MEDIA_BASE_URL` set to the R2 download
origin at build time, so the CSP allows them as images.

## Not found

`src/app/not-found.tsx` answers every address that doesn't exist (status 404):
the landing header, the six-dot mark with its last dot fallen out of the arc,
what happened, and links to the homepage and GlowFeed. The dot drops once, and
not at all with reduced motion.

## Members only

GlowFeed and its picks are public. Guests can pick a date and time on a card.
Book and See more take them through client sign-in before opening the Look’s
booking steps. Book carries the service, location, date and selected time.
Explore uses `MembersOnly` to check the session and send guests to `/login`.

Professionals share links to win clients, so public GlowIDs (`/glowid/{id}`),
professional pages (`/p`), Looks (`/looks`) and the booking steps (`/book`) open
for everyone. Visitors get "Sign in" and "Join StyleUp" in the header. A shared
booking link lets guests browse services and times. Sending a request requires
a client account. The API controls access to hidden profiles, photos and visits.

The page a guest was on or tried to open (including booking details, for an hour,
StyleUp paths only, `src/lib/return-path.ts`) opens again after they sign in, or
from "Continue" at the end of client onboarding; professionals return to any of
these pages except a booking. Otherwise signing in opens GlowFeed for clients
and professionals alike, never their own GlowID, and signing out forgets the
saved page. The landing, About, Contact and account pages stay open to everyone.
This decides what the browser shows; the API keeps its own rules for each
request.

## Explore

`/explore` is for finding a professional; GlowFeed stays for inspiration.

- The page sits on the app canvas: white with soft World-colour glows at the
  top, running behind the header, which stays clear until the page scrolls and
  then turns frosted white.
- One search field for a name, a GlowID (with or without `@`) or a service. It
  searches from three characters, 350 ms after typing stops, and says so below
  shorter text. An exact GlowID comes first. The placeholder shrinks a little on
  narrow phones so it is never cut off; typed text stays 17px, because iOS zooms
  in on fields below 16px.
- A rail of the six Worlds plus All Worlds, in World tints, sits under the
  search. On phones it scrolls sideways to the screen edge; from 640 px it
  wraps.
- Explore covers the Hair pilot: it always searches Brooklyn (the API's
  `city` filter) and prices are in US dollars. There is no location or
  currency choice and the browser's location is never asked for; bring Near
  me, cities and currencies back when other places open.
- Filters: Price (dollar bands), a "Taking bookings" switch and Order (Best
  match, price either way, as a dropdown whose chevron sits inside the field).
  On phones the filters open as a bottom sheet from a Filters button with a
  count; from 1024 px they are a sticky white panel beside the results.
- Search, World and filters live in the address, so links, reload and Back
  restore them.
- Cards: the latest Look as the cover (linking to the Look) or the
  professional's initial on the World tint, the World tag, the profile photo,
  name (linking to the GlowID), handle and business, specialty, then Location,
  From (lowest dollar price) and Next opening when the API has them. Buttons: View profile, and Book only when the
  professional is ready for bookings; otherwise "Not taking bookings yet"
  (Hair) or "Booking coming soon" (other Worlds). One column on phones, two
  from 640 px.
- Choosing a World other than Hair shows a solid World panel: booking is coming
  soon, with the same waitlist button as GlowFeed.
- States: skeleton cards while loading, a retry for errors, and empty states
  that say what to change (clear search and filters, or browse Hair). Twelve results at a time, with "Show more professionals".

## Booking

The booking screens started from the "Book an appointment" Figma flow; its
steps now share the Look page's design. Code is in
`src/components/booking/`.

- `/p/{slug}` is the professional profile: the latest Look as the photo, the
  name in the display face, Portfolio, Services and About tabs, and "Book
  {name}" with Share. On desktop the photo stays on the left.
- `/book/{slug}` runs three steps in the address (`step`, `service`,
  `location`, `date`, `start`, `look`, `ref`), so Back, refresh and shared
  links keep every choice. The steps are "Choose a service", "Choose a time" (a
  week of days, then Morning, Afternoon and Evening times) and "Check your
  request" (reference photos, the ticket, Request appointment). The screen uses
  the Look page's frame: "Step 1 of 3" with its bar, the title, the
  professional, then one white card with the step and its action, which stays
  in reach while the card scrolls. From 960px the professional's latest Look
  (else their photo or initials) stays beside it; phones skip the photo.
- Photos for a Look or a request upload through `usePhotoUploads`
  (`components/onboarding/use-photo-uploads.ts`): several can be picked at once,
  three are sent at a time and the server checks them one by one. Every photo
  shows its own progress and can be removed or tried again, and nothing is sent
  while one has failed. A Look holds ten photos; a request holds five, counting
  the Look it came from, and keeps them when going back to the times. Photos
  that are never used are deleted on leaving.
- A Look's page runs the same time and review steps inside its own card
  (`look-booking.tsx`, `LookBookingSteps`), with the choices in the Look's own
  address, so Back, refresh and signing in again return to the same step. The
  Look always travels with the request. Times there read 9:00 AM, like the next
  opening above them, in the professional's time zone.
- Times come only from the availability API, in the appointment's time zone,
  on the 24-hour clock except on a Look's page. A note names the zone when the visitor's clock
  differs. A day the server has no time for is struck through.
- Requests send an `Idempotency-Key` kept per request in session storage, so a
  double click or a retry books once. A taken or past time sends the client
  back to the times.
- Booking is for members, like the rest of the app (see Members only). If a
  session ends mid-booking, the review asks them to sign in again and the
  started booking (only its path) is opened again afterwards, or from
  "Continue booking" at the end of onboarding.
- During professional setup the city is fixed to Brooklyn, the pilot, and the
  time zone to New York. "I travel to my clients" keeps the professional's place
  as `COMES_TO_YOU` with a city and no street address. Their clients must give
  an address with the request; it is sent as the booking's private note, so only
  the two of them see it.
- `/bookings/{id}?sent=1` is "Request sent", worded from the real status.
  `/bookings` ("Bookings") opens with "Your next visit" in a card, then the rest
  of Upcoming, with cancelled future visits below, and Past with Book again. `/bookings/{id}` and the professional's
  `/studio/appointments/{id}` share one layout (`booking/visit-detail.tsx`): the
  date and facts in a card, the reference photos beside it on desktop, and the
  actions beside the title, or under the card on phones.
- `MemberPage` supplies the shared navbar for signed-in app screens, including
  GlowFeed, Explore, GlowID, studio editors and booking. Desktop
  places the wordmark on the left, destinations in the middle, and the bell and
  the member's name on the right. Their photo (or initials)
  and name, cut short with "…" when long (`account-menu.tsx`), drop down GlowID
  and Sign out. Below 960px the header keeps only the wordmark and Sign out, and
  the full set of tabs, GlowID included, sits at the bottom. Clients get Bookings. Professionals get Appointments and
  Create. A destination has one name: the same in the navbar, the mobile tabs and
  its page title (Create opens New Look). Studio and booking
  actions sit above the mobile tabs. Both bars respect unsaved editor changes.
  Back on a new Look and on Appointments returns to the screen it was opened
  from, or to Your Looks and GlowID when there is none.
- Appointments and Bookings are built from the same parts
  (`booking/visit-list.tsx`): the tabs, the bordered card for what comes first,
  the rows and the empty states. From 960px the rows share columns (date,
  service and person, time and place, status and actions); on phones they stack.
- `StudioScreen` takes `wide` to line up with the navbar, and `titleActions` for
  buttons beside the title on desktop. The Look editor uses both: photos on the
  left, the rest on the right. On phones its buttons end the form, and in a
  `Panel` they stay at the bottom. Photos can be dropped anywhere on the form.
  For verified members the bell drops notifications down from
  the header (`notifications/notification-bell.tsx`). They have no page of
  their own; `/notifications` opens GlowFeed.
  Landing, About and Contact use the public site menu.

Not built, because the backend has no support yet: feedback after a visit,
rescheduling, instant booking and Connect/Circles on the profile.

## GlowID, the one profile page

`/glowid/{id}` is a person's only profile address. Its owner gets the page with
edit buttons; everyone else gets the public page. "View as public" shows the
owner what others see. There is no `/account` page: `/glowid` finds your own
page, and old `/account` links redirect there. Administrators have no GlowID,
so `/glowid` shows them their plain account page.

- A professional's page uses the Look page's frame and World glow: one rounded
  photo beside the name, handle, World, bio and actions, then the tabs. Without
  a profile photo the latest Look stands in, then initials. Phones get a compact
  header instead: a small round photo beside the name and handle, with the bio
  below. Profile photos are saved square; the editor marks the circle people
  see. On phones Book stays above the
  bottom tabs; wider, it follows the intro.
- Professionals (`studio/owner-profile.tsx`) see that layout with an edit
  button on the photo, intro, Looks, services, hours, website and locations.
  "Only you see this" holds the page status, requests, email and account type;
  there is no Settings, and Sign out is only in the header (in the name menu on desktop), for clients
  too.
  `Panel` takes `narrow` for one-column content such as Share. Editors open in a `Panel` over the page and are the same screens used
  in setup under `/studio/*`; `StudioScreen` and `useExit` adapt them.
- Clients (`glowid/glowid-home.tsx`) see the dark GlowID card with a six-World
  ring and QR code and edit it in place. Bookings, Haircuts and Settings beside
  it are tabs: the chosen one opens right below, starting with the next visits. Profiles are private until the owner makes them public, and client
  photos are never public, so initials stand in. The World gradient covers the
  whole page, including the room behind the bottom tabs, and
  the professional page does the same with its paper colour.
- `/bookings/haircuts` shows the reference sent with each completed visit,
  since the backend stores no photo of the result.
- Large names use `fitName`, so the longest word always fits its container.
- Professional setup runs Worlds, Studio details, Your menu, Your Looks, Your
  week, Share. The menu comes before Looks so a Look can link to a service.
- Setup progress is separate segments (`ui/step-bar.tsx`), as in client
  onboarding.

Not built, because the backend has no support yet: Beauty Circles, Saved,
Glows, sensitivities and notification settings.

## Interim photographs

The landing sections reference interim photographs in `public/styleup/` through `WORLD_STORIES` in `src/components/landing/content.ts` and `PHOTO` in `src/components/landing/landing-sections.tsx`. Replace them with approved exports per World; Body and Skin currently reuse near-identical crops.

## Authentication and GlowID

Phase 02 uses the same Outfit display and DM Sans form typography as the
landing page. `AuthShell` applies one full-viewport background to registration,
sign-in, verification, recovery, and onboarding. It draws on the existing
landing gradients for lavender, cool grey, rose and warm cream. Sign-in and
registration use the supplied Brooklyn portrait for clients and the studio team
portrait for professionals. The photo sits beside the form from 768 px; phones
skip it, so the form comes first. From 1024 px the page fits the viewport, with scrolling inside
the form panel if the window is short or feedback needs more space. Recovery and
verification use a centered form.

Both signup variants use a shared, editable GlowID field with a fixed @ prefix, debounced availability, and inline feedback. A wrong format is only marked as an error once the form is sent, and clears when corrected. The backend claims the validated handle during signup and verifies email using a link. Setup
collects an optional Client city or Professional business location, followed by
supported World memberships or explicit waitlist choices. The account area
shows the assigned GlowID and the API’s Professional readiness checklist.
The MVP account and media APIs do not attach profile photos, persist separate
Client World preferences, or geocode coordinates to an address.

## Client onboarding

After signup, a client goes through `/onboarding` in one mobile column (the
390 × 844 design frame, centred on wider screens): photo (step 2 of 4), location
(3), Beauty Worlds (4), then "You're in". The canvas is white with three soft
glows: blue `#3975EF` at 20% top left, gold `#EBA52B` at 16% top right and
magenta `#C34FA8` at 20% on the right. Titles use the site display face. The
primary action is the blue-violet-coral gradient pill; secondary actions are
white pills with a gradient border. World tiles use one fixed category image
per World and take the World colour when chosen. A chosen photo opens in a
framing editor, a circle as everywhere the photo is shown: drag (or arrow keys) to reposition,
pinch, the slider or +/− to zoom up to 3×. Only the framed area is uploaded.
From 960px the steps move to the right half and the whole left half, edge to
edge, is the World blend: a white profile card in the
middle (the framed photo in a six-World ring, name, GlowID, then area and
chosen Worlds as tinted chips), and "One GlowID. Six Beauty Worlds." in large
white display type at the bottom. The card updates as the client answers and
is hidden from assistive technology, since the form says the same. The Worlds grid becomes three columns, shorter on screens
under 820px tall. "You're in" centers a compact card with the framed photo or
initials, the full name, GlowID, and a button to continue. The onboarding
route has no navigation bar. From 1024 px the page fits the viewport, with
scrolling inside the active panel if the window or text size needs more room.
Professionals choose their Worlds before continuing to their studio setup.
