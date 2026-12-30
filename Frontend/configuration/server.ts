import "server-only";

import { publicConfig } from "@/configuration/public";

export function serverConfig() {
  return {
    showSidebarBrandName: process.env.SHOW_SIDEBAR_BRAND_NAME === "true",
    apiUrl: (process.env.BACKEND_URL ?? publicConfig.apiUrl).replace(/\/$/, ""),
  };
}
