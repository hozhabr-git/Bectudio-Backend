import { describe, expect, it } from "vitest";

import { validateAddBrandMemberFormData } from "@/features/admin/brands/types";

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    data.set(key, value);
  }
  return data;
}

describe("add brand member form", () => {
  it("accepts email, password, display name, and role", () => {
    const result = validateAddBrandMemberFormData(
      formData({
        brand_id: "brand-1",
        email: " Ada@Example.com ",
        password: "long-enough",
        full_name: " Ada Lovelace ",
        role: "OWNER",
      }),
    );

    expect(result.error).toBeNull();
    expect(result.data).toEqual({
      brandId: "brand-1",
      email: "ada@example.com",
      password: "long-enough",
      fullName: "Ada Lovelace",
      role: "OWNER",
      assignment: "none",
      projectId: null,
    });
  });

  it("requires a project name selection for project assignment", () => {
    expect(
      validateAddBrandMemberFormData(
        formData({
          brand_id: "brand-1",
          email: "ada@example.com",
          password: "long-enough",
          full_name: "Ada",
          assignment: "project",
        }),
      ).error,
    ).toBe("Choose a project.");

    expect(
      validateAddBrandMemberFormData(
        formData({
          brand_id: "brand-1",
          email: "ada@example.com",
          password: "long-enough",
          full_name: "Ada",
          assignment: "project",
          project_id: "project-1",
        }),
      ).data?.projectId,
    ).toBe("project-1");
  });

  it("assigns every member as owner", () => {
    const result = validateAddBrandMemberFormData(
      formData({
        brand_id: "brand-1",
        email: "ada@example.com",
        password: "long-enough",
        full_name: "Ada",
        role: "BRAND_SPECIALIST",
      }),
    );

    expect(result.data?.role).toBe("OWNER");
    expect(result.data?.assignment).toBe("none");
  });

  it("rejects a short password and an invalid email", () => {
    expect(
      validateAddBrandMemberFormData(
        formData({
          brand_id: "brand-1",
          email: "ada@example.com",
          password: "short",
          full_name: "Ada",
        }),
      ).error,
    ).toBe("Use a password with at least 6 characters.");

    expect(
      validateAddBrandMemberFormData(
        formData({
          brand_id: "brand-1",
          email: "not-an-email",
          password: "long-enough",
          full_name: "Ada",
        }),
      ).error,
    ).toBe("Enter a valid email address.");
  });
});
