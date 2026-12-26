"use client";

import { useState } from "react";

import { describeImageSize } from "@/features/agents/runs/image-format";

export function SizedImage({
  src,
  alt,
  className,
  onError,
  onClick,
}: {
  src: string;
  alt: string;
  className?: string;
  onError?: () => void;
  onClick?: () => void;
}) {
  const [label, setLabel] = useState("");
  const frame = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        alt={alt}
        className={className}
        onError={onError}
        onLoad={(event) => {
          const image = event.currentTarget;
          setLabel(describeImageSize(image.naturalWidth, image.naturalHeight));
        }}
        src={src}
      />
      {label ? (
        <span className="block px-1 pt-1 text-left text-[11px] text-muted-foreground">
          {label}
        </span>
      ) : null}
    </>
  );

  if (!onClick) return <figure className="m-0">{frame}</figure>;

  return (
    <button className="block w-full text-left" onClick={onClick} type="button">
      {frame}
    </button>
  );
}
