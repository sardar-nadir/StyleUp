"use client";

import { Fragment, useEffect, useId, useRef } from "react";

/** Width of the curved edge, and how far it bends the page, in pixels. */
const BEZEL = 20;
const BEND = 44;
/** The long sides bow out slightly, so light fades along them. */
const BOW = 0.2;

type Paint = (
  /** Direction from the middle of the pill to its edge, one unit long. */
  outX: number,
  outY: number,
  /** Steepness of the surface: 1 at the very edge, 0 on the flat top. */
  tilt: number,
  /** Distance to the edge, in pixels. */
  inside: number,
) => readonly [red: number, green: number, blue: number, alpha: number];

/** Paints a pill-shaped piece of glass, pixel by pixel, from its surface. */
function paintPill(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  scale: number,
  paint: Paint,
) {
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  const image = context.createImageData(canvas.width, canvas.height);
  const radius = height / 2;
  let at = 0;
  for (let row = 0; row < canvas.height; row++) {
    const dy = (row + 0.5) / scale - radius;
    for (let column = 0; column < canvas.width; column++) {
      const x = (column + 0.5) / scale;
      const dx = x - Math.min(Math.max(x, radius), width - radius);
      const length = Math.hypot(dx, dy) || 1;
      const inside = radius - length;
      const tilt = 1 - Math.min(Math.max(inside / BEZEL, 0), 1);
      const outX = dx / length + BOW * ((2 * x) / width - 1);
      const outY = dy / length;
      const unit = Math.hypot(outX, outY) || 1;
      const pixel = paint(outX / unit, outY / unit, tilt, inside);
      for (const value of pixel) image.data[at++] = value;
    }
  }
  context.putImageData(image, 0, 0);
}

/**
 * Where the lens looks: red shifts left or right, green up or down, mid-grey
 * not at all. Blue marks the flat middle, where the text sits.
 */
const lens: Paint = (outX, outY, tilt) => {
  const bend = 1 - Math.sqrt(1 - tilt ** 2);
  return [
    128 - outX * bend * 127,
    128 - outY * bend * 127,
    255 * (1 - tilt ** 3),
    255,
  ];
};

/** Half-way directions of the two lights: a key light from the upper left, and
    the light that leaves the glass at the lower right. */
const KEY = [-0.13, -0.7, 0.7] as const;
const EXIT = [0.15, 0.76, 0.63] as const;

/** Light and shade on the curved edge. */
const shine: Paint = (outX, outY, tilt, inside) => {
  const up = Math.sqrt(1 - tilt ** 2);
  const facing = ([x, y, z]: readonly [number, number, number]) =>
    Math.max(outX * tilt * x + outY * tilt * y + up * z, 0);
  const light = Math.min(
    facing(KEY) ** 110 + 0.7 * facing(EXIT) ** 80 + 0.75 * tilt ** 16 + 0.05,
    1,
  );
  const shade = 0.27 * tilt ** 2 * (0.55 - 0.45 * outY);
  const alpha = light + (1 - light) * shade;
  const white = (255 * light) / alpha;
  return [
    white,
    white,
    white,
    255 * alpha * Math.min(Math.max(inside + 0.5, 0), 1),
  ];
};

/** Red, green and blue bend by slightly different amounts, as in real glass. */
const CHANNELS = [
  { name: "red", bend: 1, keep: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  {
    name: "green",
    bend: 0.92,
    keep: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
  },
  {
    name: "blue",
    bend: 0.84,
    keep: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
  },
];

/**
 * Turns the `.glass` element around it into a solid piece of glass: lit along
 * its curved edge, and bending the page behind it. Only Chromium can run an SVG
 * filter on what is behind an element; other browsers get the light and shade
 * over the plain glass from globals.css.
 */
export function LiquidGlass() {
  const id = `lens-${useId().replace(/[^\w-]/g, "")}`;
  const svg = useRef<SVGSVGElement>(null);
  const light = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = light.current;
    const glass = canvas?.parentElement;
    const filter = svg.current?.querySelector("filter");
    const map = svg.current?.querySelector("feImage");
    if (!canvas || !glass || !filter || !map) return;
    const bends = /Chrom(e|ium)\//.test(navigator.userAgent);

    const observer = new ResizeObserver(() => {
      const width = glass.offsetWidth;
      const height = glass.offsetHeight;
      if (!width || !height) return;
      paintPill(canvas, width, height, 2, shine);
      if (!bends) return;
      const lensMap = document.createElement("canvas");
      paintPill(lensMap, width, height, 1, lens);
      for (const element of [filter, map]) {
        element.setAttribute("width", String(width));
        element.setAttribute("height", String(height));
      }
      map.setAttribute("href", lensMap.toDataURL());
      glass.style.setProperty("--lens", `blur(1.5px) url(#${id})`);
    });
    observer.observe(glass);
    return () => {
      observer.disconnect();
      glass.style.removeProperty("--lens");
    };
  }, [id]);

  return (
    <>
      <svg ref={svg} aria-hidden="true" width="0" height="0">
        <filter
          id={id}
          x="0"
          y="0"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feImage x="0" y="0" preserveAspectRatio="none" result="map" />
          {CHANNELS.map(({ name, bend, keep }) => (
            <Fragment key={name}>
              <feDisplacementMap
                in="SourceGraphic"
                in2="map"
                scale={BEND * 2 * bend}
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feColorMatrix values={keep} result={name} />
            </Fragment>
          ))}
          <feBlend in="red" in2="green" mode="screen" />
          <feBlend in2="blue" mode="screen" result="page" />
          {/* White light in the middle, only as strong as the page behind is
              dark: enough for ink text (WCAG AA), none over light colours. */}
          <feColorMatrix
            in="page"
            values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -0.174 -0.586 -0.059 0 0.54"
            result="glow"
          />
          <feColorMatrix
            in="map"
            values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0"
            result="core"
          />
          <feComposite in="glow" in2="core" operator="in" />
          <feComposite in2="page" operator="over" />
        </filter>
      </svg>
      <canvas ref={light} aria-hidden="true" />
    </>
  );
}
