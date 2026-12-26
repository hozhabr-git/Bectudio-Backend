import "server-only";

import { publicConfig } from "@/configuration/public";

export function serverConfig() {
  return {
    apiUrl: (process.env.BACKEND_URL ?? publicConfig.apiUrl).replace(/\/$/, ""),
  };
}
