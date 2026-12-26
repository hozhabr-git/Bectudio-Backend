import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { isStaleDeploymentError } from "@/lib/navigation/stale-deployment";

describe("stale deployment", () => {
  it("recognizes a server action left behind by the previous publish", () => {
    expect(
      isStaleDeploymentError({
        name: "UnrecognizedActionError",
        message: 'Server Action "abc" was not found on the server.',
      }),
    ).toBe(true);
    expect(
      isStaleDeploymentError(
        new Error(
          "Failed to find Server Action. This request might be from an older or newer deployment.",
        ),
      ),
    ).toBe(true);
  });

  it("leaves ordinary failures on the error page", () => {
    expect(isStaleDeploymentError(new Error("Network request failed"))).toBe(
      false,
    );
    expect(isStaleDeploymentError(null)).toBe(false);
  });

  it("bakes a deployment id into the image and reads that same id at startup", () => {
    const dockerfile = readFileSync(
      join(process.cwd(), "docker/app/Dockerfile"),
      "utf8",
    );
    const entrypoint = readFileSync(
      join(process.cwd(), "docker/app/entrypoint.sh"),
      "utf8",
    );
    expect(dockerfile).toContain("ARG NEXT_DEPLOYMENT_ID");
    expect(dockerfile).toContain('printf \'%s\' "$id" > /tmp/next-deployment-id');
    expect(dockerfile).toContain(
      "COPY --from=build /tmp/next-deployment-id ./next-deployment-id",
    );
    expect(entrypoint).toContain("/app/next-deployment-id");
    expect(entrypoint).toContain("export NEXT_DEPLOYMENT_ID");
  });
});
