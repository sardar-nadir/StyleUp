"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import {
  MAX_ZOOM,
  placement,
  type Crop,
  type Photo,
  type Size,
} from "./photo-crop";

type Shown = Size & { url: string };

type CropUpdate = (update: (crop: Crop) => Crop) => void;

function useFrameWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry!.contentRect.width),
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function Placed({
  photo,
  crop,
  width,
  ratio = 1,
  alt,
}: {
  photo: Shown;
  crop: Crop;
  width: number;
  ratio?: number;
  alt: string;
}) {
  const drawn = placement(photo, crop, width, ratio);
  return (
    <Image
      src={photo.url}
      alt={alt}
      width={photo.width}
      height={photo.height}
      unoptimized
      draggable={false}
      style={{
        position: "absolute",
        ...drawn,
        maxWidth: "none",
      }}
    />
  );
}

/** The photo in a round frame, showing exactly the chosen crop. */
export function FramedPhoto({
  photo,
  crop,
  className,
}: {
  photo: Photo;
  crop: Crop;
  className?: string;
}) {
  const [ref, width] = useFrameWidth();
  return (
    <div ref={ref} className={className}>
      {width > 0 && <Placed photo={photo} crop={crop} width={width} alt="" />}
    </div>
  );
}

const STEP = 0.02;

/**
 * Drag (or pinch) the photo inside the frame, or use the slider. Keyboard:
 * arrow keys move it, + and - zoom.
 */
export function PhotoEditor({
  photo,
  crop,
  onCrop,
  disabled = false,
  ratio = 1,
  alt = "Your chosen profile photo",
  frameClassName,
  zoomClassName,
}: {
  photo: Shown;
  crop: Crop;
  onCrop: CropUpdate;
  disabled?: boolean;
  /** The frame's width over its height; its CSS must match. */
  ratio?: number;
  alt?: string;
  frameClassName?: string;
  zoomClassName?: string;
}) {
  const [ref, width] = useFrameWidth();
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ spread: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!disabled) return;
    pointers.current.clear();
    pinch.current = null;
  }, [disabled]);

  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const moves: Record<string, (value: Crop) => Crop> = {
      ArrowLeft: (value) => ({ ...value, x: value.x - STEP }),
      ArrowRight: (value) => ({ ...value, x: value.x + STEP }),
      ArrowUp: (value) => ({ ...value, y: value.y - STEP }),
      ArrowDown: (value) => ({ ...value, y: value.y + STEP }),
      "+": (value) => ({ ...value, zoom: value.zoom + 0.1 }),
      "=": (value) => ({ ...value, zoom: value.zoom + 0.1 }),
      "-": (value) => ({ ...value, zoom: value.zoom - 0.1 }),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onCrop(move);
  }

  return (
    <>
      <div
        ref={ref}
        className={frameClassName}
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-label="Photo framing. Drag to move it, or use the arrow keys; plus and minus zoom."
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, {
            x: event.clientX,
            y: event.clientY,
          });
          if (pointers.current.size === 2)
            pinch.current = { spread: spread(), zoom: crop.zoom };
        }}
        onPointerMove={(event) => {
          if (disabled) return;
          const last = pointers.current.get(event.pointerId);
          if (!last || !width) return;
          const next = { x: event.clientX, y: event.clientY };
          pointers.current.set(event.pointerId, next);
          const start = pinch.current;
          if (start && pointers.current.size >= 2) {
            const zoom = (start.zoom * spread()) / (start.spread || 1);
            onCrop((value) => ({ ...value, zoom }));
            return;
          }
          onCrop((value) => {
            const drawn = placement(photo, value, width, ratio);
            return {
              ...value,
              x: value.x - (next.x - last.x) / drawn.width,
              y: value.y - (next.y - last.y) / drawn.height,
            };
          });
        }}
        onPointerUp={(event) => {
          pointers.current.delete(event.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
        onPointerCancel={(event) => {
          pointers.current.delete(event.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
      >
        {width > 0 && (
          <Placed
            photo={photo}
            crop={crop}
            width={width}
            ratio={ratio}
            alt={alt}
          />
        )}
      </div>
      <label className={zoomClassName}>
        <span className="sr-only">Zoom</span>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 8h8" />
        </svg>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          disabled={disabled}
          onChange={(event) => {
            const zoom = Number(event.currentTarget.value);
            onCrop((value) => ({ ...value, zoom }));
          }}
        />
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 8h8M8 4v8" />
        </svg>
      </label>
    </>
  );
}
