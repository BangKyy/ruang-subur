"use client";

import { useState } from "react";

export function Slider({ images, judul }: { images: { url: string; jenis: string }[]; judul: string }) {
  const [i, setI] = useState(0);
  if (!images.length) {
    return <div className="flex aspect-[3/4] items-center justify-center rounded bg-ink/5 text-ink/50">Belum ada sampul</div>;
  }
  return (
    <div>
      <div className="overflow-hidden rounded bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- WebP ≤150 KB dari Storage */}
        <img src={images[i].url} alt={`${images[i].jenis} ${judul}`} className="w-full" loading={i === 0 ? "eager" : "lazy"} />
      </div>
      {images.length > 1 && (
        <div className="mt-2 flex justify-center gap-2">
          {images.map((_, k) => (
            <button
              key={k}
              type="button"
              onClick={() => setI(k)}
              aria-label={`Gambar ${k + 1}`}
              aria-current={k === i}
              className={`h-2 w-6 rounded ${k === i ? "bg-brick" : "bg-ink/20"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
