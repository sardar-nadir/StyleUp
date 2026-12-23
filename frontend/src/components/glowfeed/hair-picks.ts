/**
 * Hair inspiration picked by StyleUp. It fills GlowFeed until Hair
 * professionals publish their own Looks, and it names no professional, price
 * or opening, so nothing here can be mistaken for a bookable offer.
 */
export type HairPick = {
  slug: string;
  title: string;
  description: string;
  /** What to ask a stylist for. */
  ask: string[];
  alt: string;
  image: { src: string; width: number; height: number; focus?: string };
};

export const HAIR_PICKS: HairPick[] = [
  {
    slug: "copper-bob",
    title: "Copper Bob",
    description:
      "A chin-length bob in deep copper, worn loose and tousled so it falls across one eye.",
    ask: ["Cut", "Color", "Gloss"],
    alt: "Woman with a tousled copper-red bob, one hand at her cheek",
    image: {
      src: "/styleup/glowfeed/copper-bob.webp",
      width: 1200,
      height: 1500,
    },
  },
  {
    slug: "low-taper",
    title: "Low Taper",
    description:
      "A clean taper around the ear and neckline, with the length kept on top.",
    ask: ["Barbering"],
    alt: "Barber tapering the hair around a client's ear with clippers",
    image: {
      src: "/styleup/glowfeed/low-taper.webp",
      width: 1200,
      height: 1500,
    },
  },
  {
    slug: "knotless-braids",
    title: "Knotless Box Braids",
    description:
      "Shoulder-length knotless braids with a centre part and face-framing pieces.",
    ask: ["Braids"],
    alt: "Woman with shoulder-length black knotless box braids",
    image: {
      src: "/styleup/glowfeed/knotless-braids.webp",
      width: 1200,
      height: 1200,
      focus: "50% 35%",
    },
  },
  {
    slug: "swept-waves",
    title: "Swept-Back Waves",
    description:
      "Collar-length waves pushed back off the face, with natural movement and a little shine.",
    ask: ["Cut", "Styling"],
    alt: "Man with collar-length light brown waves swept back",
    image: {
      src: "/styleup/glowfeed/swept-waves.webp",
      width: 1199,
      height: 1500,
      focus: "50% 30%",
    },
  },
  {
    slug: "flame-shag",
    title: "Flame Shag",
    description:
      "Choppy, piece-y layers in a vivid flame red, bright from root to tip.",
    ask: ["Color", "Cut"],
    alt: "Woman with choppy bright red hair, red-stained fingers at her face",
    image: {
      src: "/styleup/glowfeed/flame-shag.webp",
      width: 1200,
      height: 1200,
    },
  },
  {
    slug: "scissor-crop",
    title: "Scissor-Cut Crop",
    description:
      "A short crop cut scissor over comb, for a softer edge than clippers give.",
    ask: ["Cut"],
    alt: "Gloved barber cutting short dark hair with scissors and a comb",
    image: {
      src: "/styleup/glowfeed/scissor-crop.webp",
      width: 1000,
      height: 1500,
    },
  },
  {
    slug: "round-brush-blowout",
    title: "Round-Brush Blowout",
    description:
      "A smooth, full blowout with a round brush, finished with a bend at the ends.",
    ask: ["Blowout"],
    alt: "Smiling stylist blow-drying a client's brown bob with a round brush",
    image: {
      src: "/styleup/glowfeed/round-brush-blowout.webp",
      width: 1200,
      height: 1001,
      focus: "40% 50%",
    },
  },
  {
    slug: "copper-curls",
    title: "Copper Curls, Carved Line",
    description:
      "Loose copper curls on top over a tight fade, with a carved line above the ear.",
    ask: ["Barbering", "Color"],
    alt: "Barber combing copper curls above a faded side with a carved line",
    image: {
      src: "/styleup/glowfeed/copper-curls.webp",
      width: 999,
      height: 1500,
      focus: "50% 40%",
    },
  },
];

export function findHairPick(slug: string) {
  return HAIR_PICKS.find((pick) => pick.slug === slug);
}
