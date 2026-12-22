export const BRAND_SLOGAN = "Your Beauty World, Connected.";

export const LANDING_MEDIA = {
  wordmark: "/styleup/styleup-logo-light.svg",
  footerWordmark: "/styleup/styleup-footer.svg",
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

export type World = (typeof WORLDS)[number];

/**
 * Example content for the animated World previews. Handles, Looks and activity
 * are illustrative; only Hair is bookable in the MVP.
 */
export const WORLD_STORIES: Record<
  World["slug"],
  {
    line: string;
    look: string;
    pro: string;
    cover: string;
    detail: string;
    activity: readonly [string, string];
  }
> = {
  hair: {
    line: "Cuts, colour and the stylists behind them.",
    look: "Copper Swing",
    pro: "noorvale",
    cover: "/styleup/hero-hair.webp",
    detail: "/styleup/step-discover.webp",
    activity: ["Saved to Fade Ideas", "Booked with Noor Vale"],
  },
  nails: {
    line: "Sets, shapes and the artists who paint them.",
    look: "Soft Blush Set",
    pro: "studio.arc",
    cover: "/styleup/hero-nails.webp",
    detail: "/styleup/tile-nails.webp",
    activity: ["Ama joined the Nails Circle", "New GlowClip"],
  },
  makeup: {
    line: "Everyday looks to red-carpet artistry.",
    look: "Crimson Lift",
    pro: "lumen.artistry",
    cover: "/styleup/hero-makeup.webp",
    detail: "/styleup/tile-makeup.webp",
    activity: ["Liked by 3 in your Circle", "New Snip"],
  },
  skin: {
    line: "Routines and the experts who guide them.",
    look: "Glass Skin Reset",
    pro: "dermabar",
    cover: "/styleup/tile-skin.webp",
    detail: "/styleup/hero-skin.webp",
    activity: ["New routine from @dermabar", "Leo followed you back"],
  },
  eyes: {
    line: "Lashes, brows and the artists who shape them.",
    look: "Smoked Plum Liner",
    pro: "lashlab",
    cover: "/styleup/tile-eyes.webp",
    detail: "/styleup/hero-eyes.webp",
    activity: ["Saved to Lash Ideas", "New GlowClip"],
  },
  body: {
    line: "Treatments and rituals for how you feel.",
    look: "Amber Glow Ritual",
    pro: "sunroom.spa",
    cover: "/styleup/hero-body.webp",
    detail: "/styleup/tile-body.webp",
    activity: ["Joined the Body Circle", "New Look"],
  },
};

export const SECTION_LINKS = [
  { label: "Beauty Worlds", href: "#beauty-worlds" },
  { label: "GlowFeed", href: "#glowfeed" },
  { label: "Circles", href: "#circles" },
  { label: "Booking", href: "#booking" },
  { label: "FAQ", href: "#faq" },
];

export const FOOTER_LINKS = [
  ...SECTION_LINKS.slice(0, 3),
  { label: "GlowID", href: "#glow-id" },
  ...SECTION_LINKS.slice(3),
];

export const FAQ = [
  {
    question: "What is StyleUp?",
    answer:
      "One place to discover beauty, share your own, connect with the people behind it and book them, across six Beauty Worlds.",
  },
  {
    question: "What is a GlowID?",
    answer:
      "Your unique @handle on StyleUp. It holds your profile, Worlds, Looks, Circles and visit history, for clients and professionals alike.",
  },
  {
    question: "What does Glow mean?",
    answer:
      "Glow a Look, GlowClip or Snip to show appreciation. Glow a profile to follow it. When they Glow you back, you are in each other's Circle.",
  },
  {
    question: "What are Circles?",
    answer:
      "Groups of people you trust. Build a beauty team of your professionals, share Looks with friends, or, as a professional, grow a network across Worlds. Circles roll out after launch.",
  },
  {
    question: "Who can post?",
    answer:
      "Everyone. Clients and professionals post Looks, GlowClips and Snips and tag the Worlds and professionals involved.",
  },
  {
    question: "Can I book an appointment?",
    answer:
      "Hair is the first bookable World. Availability depends on the professional and location. Join the waitlist for the other Worlds to hear when booking opens.",
  },
  {
    question: "How can professionals join?",
    answer:
      "Choose Join as a Professional, verify your email and set up your profile, services and the Worlds you work in.",
  },
];
