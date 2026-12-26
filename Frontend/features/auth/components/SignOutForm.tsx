"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { signOutOfBackend } from "@/lib/api";

export function SignOutForm({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    await signOutOfBackend();
    window.location.assign("/login");
  }

  return (
    <form className={className} onSubmit={onSubmit}>
      <fieldset className="min-w-0 border-0 p-0" disabled={pending}>
        {children}
      </fieldset>
    </form>
  );
}
