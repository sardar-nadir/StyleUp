import Image from "next/image";

/** Positions an original or interim photo inside a sized editorial container. */
export function Portrait({
  src,
  sizes,
  alt = "",
  eager = false,
  preload = false,
}: {
  src: string;
  sizes: string;
  alt?: string;
  eager?: boolean;
  /** Load now at normal priority, before the photo is on screen. */
  preload?: boolean;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      quality={90}
      loading={eager || preload ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
    />
  );
}
