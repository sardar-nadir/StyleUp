export const BRAND_SLOGAN = "Your Beauty World, Connected.";

/** Hair professionals; a guest signs in first and then lands here. */
export const EXPLORE_HAIR = "/explore?world=hair";

export const LANDING_MEDIA = {
  wordmark: "/styleup/styleup-logo-light.svg",
  footerWordmark: "/styleup/styleup-footer.svg",
  audiences: {
    client: {
      portrait: "/styleup/landing/audience-client.webp",
      look: "/styleup/glowfeed/knotless-braids.webp",
    },
    professional: {
      portrait: "/styleup/landing/audience-professional.webp",
      look: "/styleup/glowfeed/low-taper.webp",
    },
  },
} as const;

export const WORLDS = [
  {
    slug: "hair",
    name: "Hair",
    description:
      "Discover haircuts, styling, color, grooming and the professionals behind your next look.",
  },
  {
    slug: "nails",
    name: "Nails",
    description:
      "Explore nail artistry, manicures and designs that express your personal style.",
  },
  {
    slug: "makeup",
    name: "Makeup",
    description:
      "Discover artistry and inspiration for everyday moments and special occasions.",
  },
  {
    slug: "skin",
    name: "Skin",
    description:
      "Explore skincare services, routines and professionals who support your skin journey.",
  },
  {
    slug: "eyes",
    name: "Eyes",
    description:
      "Discover lash, brow and eye beauty services that complement your individual style.",
  },
  {
    slug: "body",
    name: "Body",
    description:
      "Explore body care, beauty treatments and experiences tailored to you.",
  },
] as const;

/** Dot centres of the six-dot arc in the StyleUp mark, as fractions. */
export const WORLD_ARC = [
  [0, 1],
  [0.184, 0.339],
  [0.392, 0],
  [0.608, 0],
  [0.816, 0.339],
  [1, 1],
] as const;

export type World = (typeof WORLDS)[number];

/** What each World covers, for the animated World previews. */
export const WORLD_STORIES: Record<
  World["slug"],
  {
    line: string;
    cover: string;
    detail: string;
    topics: readonly [string, string];
  }
> = {
  hair: {
    line: "Cuts, colour and the stylists behind them.",
    cover: "/styleup/hero-hair.webp",
    detail: "/styleup/step-discover.webp",
    topics: ["Cuts and fades", "Braids and colour"],
  },
  nails: {
    line: "Sets, shapes and the artists who paint them.",
    cover: "/styleup/hero-nails.webp",
    detail: "/styleup/tile-nails.webp",
    topics: ["Gel and acrylic", "Hand-painted art"],
  },
  makeup: {
    line: "Everyday looks to red-carpet artistry.",
    cover: "/styleup/hero-makeup.webp",
    detail: "/styleup/tile-makeup.webp",
    topics: ["Everyday", "Bridal and events"],
  },
  skin: {
    line: "Routines and the experts who guide them.",
    cover: "/styleup/tile-skin.webp",
    detail: "/styleup/hero-skin.webp",
    topics: ["Facials", "Daily routines"],
  },
  eyes: {
    line: "Lashes, brows and the artists who shape them.",
    cover: "/styleup/tile-eyes.webp",
    detail: "/styleup/hero-eyes.webp",
    topics: ["Lash sets", "Brow shaping"],
  },
  body: {
    line: "Treatments and rituals for how you feel.",
    cover: "/styleup/hero-body.webp",
    detail: "/styleup/tile-body.webp",
    topics: ["Massage", "Body care"],
  },
};

export const AUDIENCE_ANCHORS = {
  client: "for-clients",
  professional: "for-professionals",
} as const;

export const SECTION_LINKS = [
  { label: "Beauty Worlds", href: "/#beauty-worlds" },
  { label: "GlowFeed", href: "/#glowfeed" },
  { label: "Booking", href: "/#booking" },
  { label: "Clients", href: `/#${AUDIENCE_ANCHORS.client}` },
  { label: "Professionals", href: `/#${AUDIENCE_ANCHORS.professional}` },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export const FOOTER_LINKS = [
  { label: "Beauty Worlds", href: "/#beauty-worlds" },
  { label: "GlowFeed", href: "/#glowfeed" },
  { label: "GlowID", href: "/#glow-id" },
  { label: "Circles", href: "/#circles" },
  { label: "Booking", href: "/#booking" },
  { label: "FAQ", href: "/#faq" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Service", href: "/terms" },
];

export const FAQ = [
  {
    question: "What is StyleUp?",
    answer:
      "One connected place for beauty: find Looks you love, see who made them and request an appointment. It covers six Beauty Worlds, starting with Hair.",
  },
  {
    question: "What is a GlowID?",
    answer:
      "Your @handle and profile on StyleUp, for clients and professionals. You request a handle here, and it becomes yours when you create your account, if nobody else has it.",
  },
  {
    question: "Who can see my profile and visits?",
    answer:
      "Your visits are only visible to you and the professional you booked. A client profile is private until you make it public, and even then your photo and visits stay private. Professionals choose when to publish their page.",
  },
  {
    question: "Can I book an appointment?",
    answer:
      "Hair comes first, with a pilot planned in Brooklyn. Only services a professional has opened for booking can be requested, and you pay at the shop. For the other Worlds, join the waitlist to hear when booking opens.",
  },
  {
    question: "Who can post?",
    answer:
      "Professionals can publish photo Looks in Hair. GlowClips, Snips and posts from clients are planned for later.",
  },
  {
    question: "What are Glow and Circles?",
    answer:
      "Both are planned for after launch. Glow a Look to show you appreciate it, or Glow a profile to follow it. When they GlowBack, you’re in each other’s Circle. A named Circle, like a wedding group, needs its own invitation.",
  },
  {
    question: "How can professionals join?",
    answer:
      "Choose Join as a Professional, create your account, then add your services, hours and Looks. Your GlowID, Looks and services stay yours whichever shop you work in. You decide when your page goes live, and you can keep using your current tools.",
  },
];
