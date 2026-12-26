"use client";

import { InlineLoader as GenerativeInlineLoader } from "generative-loaders";

type InlineLoaderProps = {
  className?: string;
  label?: string;
  size?: number;
  variant?: "matrix";
};

/** A consistent, accessible activity indicator for AI-backed interactions. */
export function InlineLoader({
  className,
  label = "The agent is thinking",
  size = 24,
  variant = "matrix",
}: InlineLoaderProps) {
  return (
    <GenerativeInlineLoader
      className={className}
      label={label}
      size={size}
      variant={variant}
    />
  );
}
