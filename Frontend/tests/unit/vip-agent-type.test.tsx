import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AgentTypeInput } from "@/features/admin/skill-lines/components/AgentTypeInput";
import { VipAgentTypeOptions } from "@/features/admin/skill-lines/components/VipAgentTypeOptions";
import {
  assignedSidebarAgentName,
  resolveTypedAgentType,
  vipAgentTypeLabel,
} from "@/features/admin/skill-lines/types";

describe("VIP agent types", () => {
  it("includes Copy Writer with the other agent types", () => {
    expect(vipAgentTypeLabel("COPY_WRITER")).toBe("Copy Writer");
    render(
      <select aria-label="Agent type">
        <VipAgentTypeOptions />
      </select>,
    );
    expect(screen.getByRole("option", { name: "Copy Writer" })).toHaveValue(
      "COPY_WRITER",
    );
    expect(screen.getByRole("option", { name: "Plugin" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Graphic Designer" }),
    ).toBeInTheDocument();
    expect(resolveTypedAgentType("Graphic Designer")).toBe("IMAGE_GENERATOR");
    expect(resolveTypedAgentType("image generator")).toBe("IMAGE_GENERATOR");
    expect(resolveTypedAgentType("plugin")).toBe("PLUGIN");
    expect(resolveTypedAgentType("Campaign Studio")).toBe("CAMPAIGN_STUDIO");
    expect(resolveTypedAgentType("not an agent")).toBeNull();
    expect(assignedSidebarAgentName("PUBLICATION")).toBe("Publication");
    expect(assignedSidebarAgentName("SOCIAL")).toBe("Social");
    expect(assignedSidebarAgentName("IMAGE_GENERATOR")).toBe("Image Generator");
    expect(assignedSidebarAgentName("VIDEO_GENERATOR")).toBe("Video Generator");
    expect(assignedSidebarAgentName("CAMPAIGN_MAKER")).toBe("Campaign");
    expect(assignedSidebarAgentName("COPY_WRITER")).toBe("Copywriter");
    expect(assignedSidebarAgentName("SECURE_CHAT")).toBe("Secure chat");
    render(<AgentTypeInput id="agent-type" />);
    expect(screen.getByRole("combobox", { name: "Choose agent type" })).toHaveAttribute(
      "type",
      "text",
    );
  });
});
