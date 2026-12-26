import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const nginxConfig = readFileSync(
  join(process.cwd(), "docker", "nginx", "nginx.conf"),
  "utf8",
);

describe("tenant host nginx", () => {
  it("keeps a brand subdomain on that host", () => {
    expect(nginxConfig).toContain("server_name app.bextudio.com *.bextudio.com;");
    expect(nginxConfig).toContain("return 301 https://$host$request_uri;");
    expect(nginxConfig).toContain("large_client_header_buffers 8 128k;");
    expect(nginxConfig).toContain(
      "map $upstream_http_x_nextjs_action_not_found $stale_build_redirect {",
    );
    expect(nginxConfig).toContain('proxy_hide_header x-nextjs-action-not-found;');
    expect(nginxConfig).toContain(
      "add_header x-action-redirect $stale_build_redirect always;",
    );
    expect(nginxConfig).not.toContain("https://app.bextudio.com$request_uri");
  });
});
