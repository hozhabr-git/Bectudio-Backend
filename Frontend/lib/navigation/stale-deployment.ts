/** Set while a stale publish is reloading, so a second failure stays on the error page. */
export const STALE_DEPLOYMENT_RELOAD_KEY = "bextudio-stale-deployment-reload";

let reloadingForStaleDeployment = false;

/**
 * Chrome can still be running the previous publish. Next.js then rejects the
 * server action because that id does not exist on the new server.
 */
export function isStaleDeploymentError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const record = error as { name?: unknown; message?: unknown };
  const name = typeof record.name === "string" ? record.name : "";
  const message = typeof record.message === "string" ? record.message : "";
  if (name === "UnrecognizedActionError") return true;
  return (
    message.includes("Failed to find Server Action") ||
    message.includes("was not found on the server") ||
    message.includes("older or newer deployment")
  );
}

/** Reload the document once so the tab picks up the publish that is running now. */
export function reloadOnceForStaleDeployment() {
  if (reloadingForStaleDeployment || typeof window === "undefined") return false;
  try {
    if (window.sessionStorage.getItem(STALE_DEPLOYMENT_RELOAD_KEY) === "1") {
      return false;
    }
    window.sessionStorage.setItem(STALE_DEPLOYMENT_RELOAD_KEY, "1");
  } catch {
    return false;
  }
  reloadingForStaleDeployment = true;
  window.location.reload();
  return true;
}

export function clearStaleDeploymentReload() {
  if (reloadingForStaleDeployment || typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(STALE_DEPLOYMENT_RELOAD_KEY);
  } catch {
    // Private mode can block storage. The page still works.
  }
}
