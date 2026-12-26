import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/admin/skill-lines/actions", () => ({
  assignBrandVipSkillAction: vi.fn(),
  omitBrandVipSkillAction: vi.fn(),
  setVipSkillRuntimeAction: vi.fn(),
}));

import { WaitingSkillList } from "@/features/admin/skill-lines/components/WaitingSkillList";

const skills = [
  {
    key: "COPY",
    name: "skills Rahmani Copywriter",
    runtimeAgentKey: "PLUGIN",
    studio: false,
    assigned: false,
  },
  {
    key: "KNOW",
    name: "skills Rahmani Knowledge",
    runtimeAgentKey: "PLUGIN",
    studio: false,
    assigned: false,
  },
  {
    key: "ARCH",
    name: "skills Rahmani Architecture Accessibility Reviewer",
    runtimeAgentKey: "PLUGIN",
    studio: false,
    assigned: false,
  },
];

describe("waiting skill search", () => {
  it("filters the general waiting list by skill name", async () => {
    const user = userEvent.setup();
    render(<WaitingSkillList brandId="brand-1" skills={skills} />);

    expect(screen.getByText("Copywriter", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Knowledge", { selector: "p" })).toBeInTheDocument();
    expect(
      screen.getByText("skills Rahmani Architecture Accessibility Reviewer", { selector: "p" }),
    ).toBeInTheDocument();

    await user.type(screen.getByRole("searchbox", { name: "Search waiting skills" }), "access");

    expect(
      screen.getByText("skills Rahmani Architecture Accessibility Reviewer", { selector: "p" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Copywriter", { selector: "p" })).not.toBeInTheDocument();
    expect(screen.queryByText("Knowledge", { selector: "p" })).not.toBeInTheDocument();

    await user.clear(screen.getByRole("searchbox", { name: "Search waiting skills" }));
    await user.type(screen.getByRole("searchbox", { name: "Search waiting skills" }), "nomatch");

    expect(screen.getByText("No waiting skill matches that search.")).toBeInTheDocument();
  });
});
