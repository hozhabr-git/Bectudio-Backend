export const publicConfig = {
  apiUrl: (process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:4000/api/v1").replace(/\/$/, ""),
  tenantRootDomain: process.env.NEXT_PUBLIC_TENANT_ROOT_DOMAIN ?? "localhost",
};
