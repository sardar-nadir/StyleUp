"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";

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

/**
 * A Look photo from private storage: its signed link is requested only when
 * the frame nears the screen. Shows a soft placeholder until then, and if the
 * photo is no longer available.
 */
export function LookPhoto({
  image,
  alt,
  sizes,
  eager = false,
}: {
  image: Pick<LookImage, "accessUrl"> & Partial<LookImage>;
  alt: string;
  sizes: string;
  eager?: boolean;
}) {
  const [ref, near] = useNearView<HTMLSpanElement>();
  const [url, setUrl] = useState<string | null>();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!near && !eager) return;
    let live = true;
    signedImageUrl(image.accessUrl).then(
      (value) => live && setUrl(value?.url ?? null),
      () => live && setUrl(null),
    );
    return () => {
      live = false;
    };
  }, [eager, image.accessUrl, near]);

  return (
    <span ref={ref} className={styles.photo} data-loaded={loaded || undefined}>
      {url && (
        <Image
          src={url}
          alt={alt}
          fill
          sizes={sizes}
          unoptimized
          onLoad={() => setLoaded(true)}
        />
      )}
    </span>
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
  const [loaded, setLoaded] = useState(false);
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
        onLoad={() => setLoaded(true)}
      />
    </span>
  );
}
