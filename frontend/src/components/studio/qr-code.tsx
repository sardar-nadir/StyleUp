"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

/**
 * A QR code for `value`, drawn as one SVG path so it stays sharp at any size
 * and prints cleanly. Medium error correction survives a scuffed screen.
 */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { size, path } = useMemo(() => {
    const code = qrcode(0, "M");
    code.addData(value);
    code.make();
    const count = code.getModuleCount();
    const margin = 2;
    let d = "";
    for (let row = 0; row < count; row++)
      for (let col = 0; col < count; col++)
        if (code.isDark(row, col))
          d += `M${col + margin} ${row + margin}h1v1h-1z`;
    return { size: count + margin * 2, path: d };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      data-qr-value={value}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#111115" />
    </svg>
  );
}
