"use client";

import type { KeyboardEvent, ReactNode } from "react";

import { cn } from "@/lib/utils";

type AgentSwitchOption<T extends string> = {
  id: string;
  label: ReactNode;
  panelId?: string;
  value: T;
};

type AgentSwitchProps<T extends string> = {
  "aria-label": string;
  className?: string;
  disabled?: boolean;
  onValueChange: (value: T) => void;
  options: readonly AgentSwitchOption<T>[];
  value: T;
};

/** A compact, shared control for switching between agent working modes. */
export function AgentSwitch<T extends string>({
  "aria-label": ariaLabel,
  className,
  disabled = false,
  onValueChange,
  options,
  value,
}: AgentSwitchProps<T>) {
  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    activeValue: T,
  ) => {
    const activeIndex = Math.max(
      options.findIndex((option) => option.value === activeValue),
      0,
    );
    let nextIndex: number;

    switch (event.key) {
      case "ArrowRight":
        nextIndex = (activeIndex + 1) % options.length;
        break;
      case "ArrowLeft":
        nextIndex = (activeIndex - 1 + options.length) % options.length;
        break;
      case "Home":
        nextIndex = 0;
        break;
      case "End":
        nextIndex = options.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextOption = options[nextIndex];
    if (!nextOption) return;
    onValueChange(nextOption.value);
    document.getElementById(nextOption.id)?.focus();
  };

  return (
    <div
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 rounded-lg bg-muted p-[3px]",
        className,
      )}
      role="tablist"
    >
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            aria-controls={option.panelId}
            aria-selected={active}
            className={cn(
              "min-w-0 rounded-md border px-2 py-1 text-sm font-medium leading-5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "border-transparent bg-background text-foreground shadow-sm"
                : "border-transparent bg-transparent text-muted-foreground hover:text-foreground",
            )}
            disabled={disabled}
            id={option.id}
            key={option.id}
            onClick={() => onValueChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, option.value)}
            role="tab"
            tabIndex={active ? 0 : -1}
            type="button"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
