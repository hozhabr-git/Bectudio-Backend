"use client";

import { useEffect } from "react";

import {
  clearStaleDeploymentReload,
  isStaleDeploymentError,
  reloadOnceForStaleDeployment,
} from "@/lib/navigation/stale-deployment";

/** After a healthy page stays up, allow the next publish to reload again. */
export function StaleDeploymentGuard() {
  useEffect(() => {
    const timer = window.setTimeout(clearStaleDeploymentReload, 4000);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}

export function useStaleDeploymentReload(error: unknown) {
  useEffect(() => {
    if (!isStaleDeploymentError(error)) return;
    reloadOnceForStaleDeployment();
    const retryOnline = () => { reloadOnceForStaleDeployment(); };
    window.addEventListener("online", retryOnline);
    return () => window.removeEventListener("online", retryOnline);
  }, [error]);
}
