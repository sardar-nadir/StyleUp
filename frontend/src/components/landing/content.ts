export const BRAND_SLOGAN = "Your Beauty World, Connected.";

export const LANDING_MEDIA = {
  wordmark: "/styleup/styleup-logo-light.svg",
  footerWordmark: "/styleup/styleup-footer.svg",
  menu: "/styleup/menu.svg",
  glowAvatar: "/styleup/step-discover.webp",
  copperSwing: "/styleup/hero-hair.webp",
  worlds: {
    hair: "/styleup/hero-hair.webp",
    nails: "/styleup/tile-nails.webp",
    makeup: "/styleup/tile-makeup.webp",
    skin: "/styleup/landing/skin.webp",
    eyes: "/styleup/hero-eyes.webp",
    body: "/styleup/landing/body.webp",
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

export type World = (typeof WORLDS)[number];

export const SECTION_LINKS = [
  { label: "Beauty Worlds", href: "#beauty-worlds" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "For Professionals", href: "#professionals" },
  { label: "About", href: "#about" },
];

export const FOOTER_LINKS = [
  ...SECTION_LINKS.slice(0, 2),
  { label: "GlowID", href: "#glow-id" },
  { label: "Professionals", href: "#professionals" },
  SECTION_LINKS[3],
];

export const FAQ = [
  {
    question: "What is StyleUp?",
    answer:
      "StyleUp brings beauty discovery, personal and professional identity, relationships and services together.",
  },
  {
    question: "Who is StyleUp for?",
    answer:
      "Anyone exploring beauty and personal style, as well as independent beauty professionals, barbers, stylists, salons and beauty creators.",
  },
  {
    question: "What are the six Beauty Worlds?",
    answer:
      "Hair, Nails, Makeup, Skin, Eyes and Body. Each World has its own inspiration, professionals and services.",
  },
  {
    question: "Can I book an appointment?",
    answer:
      "Hair is the first bookable World. Availability depends on the professional and location. You can explore the other Worlds and join their waitlists for booking updates.",
  },
  {
    question: "How can professionals join?",
    answer:
      "Choose Join as a Professional to create a professional account. Verify your email to start setting up your profile and choose the Worlds you work in.",
  },
];
