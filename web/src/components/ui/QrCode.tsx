"use client";
import React from "react";

/** Deterministic visual SVG barcode/QR preview for SKUs on warehouse floor screens */
export function SkuQrPreview({ value, size = 56 }: { value: string; size?: number }) {
  const cells = 9;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rects: React.ReactNode[] = [];
  const step = size / cells;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const isCorner = (r < 2 && c < 2) || (r < 2 && c >= cells - 2) || (r >= cells - 2 && c < 2);
      const bit = ((hash >>> ((r * cells + c) % 28)) ^ (r * 7 + c * 13)) & 1;
      if (isCorner || bit === 1) {
        rects.push(
          <rect
            key={`${r}-${c}`}
            x={c * step}
            y={r * step}
            width={step}
            height={step}
            fill="currentColor"
          />
        );
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="rounded bg-white p-1 text-slate-900 border border-slate-200"
      aria-label={`QR code for ${value}`}
    >
      {rects}
    </svg>
  );
}
