"use client";

import Image from "next/image";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import {
  copyPhoto,
  hasPhoto,
  keepPhoto,
  loadPhoto,
  takePhoto,
} from "@/lib/kept-photos";

import { signedImageUrl, type LookImage } from "./feed-api";
import styles from "./glowfeed.module.css";

/** True once the element comes within `margin` of the viewport; stays true. */
export function useNearView<T extends Element>(margin = "600px") {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setNear(true);
      },
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [margin, near]);
  return [ref, near] as const;
}

/** Puts a loaded image in its frame; one shown before doesn't fade in again. */
function show(
  frame: HTMLElement,
  image: HTMLImageElement,
  alt: string,
  fade: boolean,
) {
  image.alt = alt;
  if (!fade) frame.dataset.loaded = "";
  frame.replaceChildren(image);
  if (fade) {
    // Drawn once as it starts, so there is something to fade from.
    void image.offsetWidth;
    frame.dataset.loaded = "";
  }
}

/** Shows the kept image, if there is one. For layout effects: before paint. */
function showKept(
  frame: HTMLElement | null,
  key: string | null | undefined,
  alt: string,
  take = takePhoto,
) {
  if (!frame) return;
  if (frame.dataset.photo === key) {
    const shown = frame.querySelector("img");
    if (shown) shown.alt = alt;
    return;
  }
  frame.dataset.photo = key ?? "";
  frame.replaceChildren();
  delete frame.dataset.loaded;
  const image = key && take(key);
  if (image) show(frame, image, alt, false);
}

/**
 * A photo from private storage: its signed link is requested only when the
 * frame nears the screen, and once loaded the photo is kept for the other pages
 * it appears on. The frame has `data-loaded` while it shows a photo, so what is
 * behind it (a tint, initials) stays until then, or for good when there is none.
 */
export function KeptPhoto({
  accessUrl,
  alt = "",
  eager = false,
  className = "",
}: {
  accessUrl: string | null | undefined;
  alt?: string;
  eager?: boolean;
  className?: string;
}) {
  const [frame, near] = useNearView<HTMLSpanElement>();
  useLayoutEffect(
    () => showKept(frame.current, accessUrl, alt),
    [accessUrl, alt, frame],
  );

  useEffect(() => {
    const element = frame.current;
    if (!element || !accessUrl || !(near || eager)) return;
    if ("loaded" in element.dataset) return;
    let live = true;
    loadPhoto(accessUrl, signedImageUrl).then(
      (image) => {
        if (live && image) show(element, image, alt, true);
      },
      () => {
        // What is behind the photo stays.
      },
    );
    return () => {
      live = false;
    };
  }, [accessUrl, alt, eager, frame, near]);

  return <span ref={frame} className={`${styles.kept} ${className}`} />;
}

/** A Look photo, filling its frame over a soft placeholder. */
export function LookPhoto({
  image,
  alt,
  eager,
}: {
  image: Pick<LookImage, "accessUrl">;
  alt: string;
  eager?: boolean;
}) {
  return (
    <KeptPhoto
      accessUrl={image.accessUrl}
      alt={alt}
      eager={eager}
      className={styles.photo}
    />
  );
}

/** A bundled photo (Hair picks), with an optional focal point. */
export function StaticPhoto({
  src,
  alt,
  sizes,
  focus,
  eager = false,
}: {
  src: string;
  alt: string;
  sizes: string;
  focus?: string;
  eager?: boolean;
}) {
  const key = `${src} ${sizes}`;
  // Nothing is kept yet on a first visit, so this matches the server's page.
  const [before] = useState(() => hasPhoto(key));
  const [loaded, setLoaded] = useState(false);
  if (before) return <KeptStatic photoKey={key} alt={alt} />;
  return (
    <span className={styles.photo} data-loaded={loaded || undefined}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        quality={75}
        priority={eager}
        style={focus ? ({ objectPosition: focus } as CSSProperties) : undefined}
        onLoad={(event) => {
          setLoaded(true);
          const copy = event.currentTarget.cloneNode() as HTMLImageElement;
          copy.loading = "eager";
          keepPhoto(key, copy).catch(() => {
            // It loads as usual next time.
          });
        }}
      />
    </span>
  );
}

const takeOrCopy = (key: string) => takePhoto(key) ?? copyPhoto(key);

function KeptStatic({ photoKey, alt }: { photoKey: string; alt: string }) {
  const frame = useRef<HTMLSpanElement>(null);
  useLayoutEffect(
    () => showKept(frame.current, photoKey, alt, takeOrCopy),
    [alt, photoKey],
  );
  return <span ref={frame} className={`${styles.kept} ${styles.photo}`} />;
}
