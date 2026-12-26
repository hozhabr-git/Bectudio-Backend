const defaultRedirectPath = "/home";
const adminHomePath = "/admin";
const adminLoginPath = "/admin/login";
const userLoginPath = "/login";

export const postLoginPathCookie = "bextudio_post_login";
const internalRedirectOrigin = "https://bextudio.internal";

function hasControlCharacter(value: string) {
  return /[\u0000-\u001f\u007f]/.test(value);
}

export function sanitizeRedirectPath(value: FormDataEntryValue | string | null) {
  if (typeof value !== "string") {
    return defaultRedirectPath;
  }

  const target = value.trim();

  if (
    target !== value ||
    !target.startsWith("/") ||
    target.startsWith("//") ||
    target.includes("\\") ||
    hasControlCharacter(target)
  ) {
    return defaultRedirectPath;
  }

  try {
    const parsed = new URL(target, internalRedirectOrigin);

    if (parsed.origin !== internalRedirectOrigin) {
      return defaultRedirectPath;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return defaultRedirectPath;
  }
}

export function isAdminPath(value: string) {
  return value === "/admin" || value.startsWith("/admin/");
}

export function resolveLoginPathForNext(nextPath: string) {
  return isAdminPath(nextPath) && nextPath !== adminLoginPath
    ? adminLoginPath
    : userLoginPath;
}

export function isAdminStaffRole(role: string | null | undefined) {
  return (
    role === "PLATFORM_OWNER" ||
    role === "SUPERVISOR" ||
    role === "INTERNAL_SPECIALIST"
  );
}

// Platform owners stay in the admin console. Other staff stay on an admin
// route they can open. Everyone else goes to the app home, which then opens
// the workspace that matches their membership.
export function resolveRoleDestination(
  role: string | null | undefined,
  requestedPath?: string | null,
) {
  const requested = sanitizeRedirectPath(requestedPath ?? null);
  const requestedAdmin =
    isAdminPath(requested) && requested !== adminLoginPath;

  if (role === "PLATFORM_OWNER") {
    return requestedAdmin ? requested : adminHomePath;
  }

  if (isAdminStaffRole(role)) {
    return requestedAdmin ? requested : "/admin/modules";
  }

  return defaultRedirectPath;
}
