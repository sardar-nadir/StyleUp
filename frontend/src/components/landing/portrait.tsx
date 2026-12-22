import Image from "next/image";

/** Positions an original or interim photo inside a sized editorial container. */
export function Portrait({
  src,
  sizes,
  alt = "",
  eager = false,
}: {
  src: string;
  sizes: string;
  alt?: string;
  eager?: boolean;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      quality={90}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
    />
  );
}
