import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
}));

vi.mock("@/features/plugin-maker/actions", () => ({
  sendPluginMakerChatAction: vi.fn(),
  savePluginMakerAction: vi.fn(),
  savePluginMakerChatsAction: vi.fn(async () => ({ ok: true })),
  listPluginMakerChatsAction: vi.fn(async () => ({ ok: true, chats: [] })),
  deletePluginMakerChatAction: vi.fn(async () => ({ ok: true })),
  deletePluginMakerAction: vi.fn(),
}));

import { PluginMakerStudio } from "@/features/plugin-maker/components/PluginMakerStudio";
import type { AccountMakerChat, PluginMakerProject } from "@/features/plugin-maker/schema";

const models = [
  { id: "anthropic/claude-opus-5.5", label: "Claude Opus 5.5" },
  { id: "anthropic/claude-sonnet-5.5", label: "Claude Sonnet 5.5" },
  { id: "openai/gpt-5.6-sol", label: "GPT 5.6 Sol" },
];

describe("plugin maker studio", () => {
  it("uses the skill chat composer and the OpenRouter model list", async () => {
    const user = userEvent.setup();
    render(
      <PluginMakerStudio
        accountId="user-1"
        defaultModelId="anthropic/claude-sonnet-5.5"
        initial={null}
        openRouterReady
        projects={[]}
        storageMessage={null}
        textModels={models}
      />,
    );

    expect(screen.queryByLabelText("Provider")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Package")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Platform")).not.toBeInTheDocument();
    expect(screen.getByLabelText("LLM model")).toHaveValue("anthropic/claude-sonnet-5.5");
    expect(screen.getByRole("option", { name: "Claude Opus 5.5" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "GPT 5.6 Sol" })).toBeInTheDocument();
    expect(screen.getByLabelText("Skill name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Try your skill" })).not.toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Message Plugin Maker"), "Make a skill");

    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
  });

  it("shows the skill thinking line while a reply is in progress", async () => {
    const user = userEvent.setup();
    const { sendPluginMakerChatAction } = await import("@/features/plugin-maker/actions");
    vi.mocked(sendPluginMakerChatAction).mockImplementation(() => new Promise(() => undefined));

    render(
      <PluginMakerStudio
        defaultModelId="anthropic/claude-sonnet-5.5"
        initial={null}
        openRouterReady
        projects={[]}
        storageMessage={null}
        textModels={models}
      />,
    );

    await user.type(screen.getByPlaceholderText("Message Plugin Maker"), "Make a skill for reviews");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByRole("button", { name: "Running" })).toBeDisabled();
    const thought = screen
      .getAllByRole("status")
      .find((node) => node.tagName === "P");
    expect(thought).toHaveAttribute(
      "aria-label",
      expect.stringMatching(/thinking|Reading|Writing/),
    );
    expect(screen.getByRole("button", { name: "Upload a zip, image, document, or reference" })).toBeInTheDocument();
  });

  it("focuses the chat box again after the reply", async () => {
    const user = userEvent.setup();
    const { sendPluginMakerChatAction } = await import("@/features/plugin-maker/actions");
    vi.mocked(sendPluginMakerChatAction).mockResolvedValue({
      ok: true,
      reply: "Who is it for?",
    });

    render(
      <PluginMakerStudio
        defaultModelId="anthropic/claude-sonnet-5.5"
        initial={null}
        openRouterReady
        projects={[]}
        storageMessage={null}
        textModels={models}
      />,
    );

    const box = screen.getByPlaceholderText("Message Plugin Maker");
    await user.type(box, "Make a skill");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(box).toHaveFocus();
    });
  });

  it("lists the chat as soon as it starts, before the skill is saved", async () => {
    const user = userEvent.setup();
    const { sendPluginMakerChatAction, savePluginMakerAction } = await import(
      "@/features/plugin-maker/actions"
    );
    vi.mocked(sendPluginMakerChatAction).mockResolvedValue({
      ok: true,
      reply: "Who is it for?",
    });
    vi.mocked(savePluginMakerAction).mockClear();
    window.localStorage.clear();

    render(
      <PluginMakerStudio
        accountId="account-a"
        defaultModelId="anthropic/claude-sonnet-5.5"
        initial={null}
        openRouterReady
        projects={[]}
        storageMessage={null}
        textModels={models}
      />,
    );

    await user.type(screen.getByPlaceholderText("Message Plugin Maker"), "Make a poster skill");
    await user.click(screen.getByRole("button", { name: "Send" }));

    const chats = await screen.findByRole("navigation", { name: "Chats" });
    expect(await within(chats).findByRole("button", { name: "Make a poster skill" })).toBeVisible();
    expect(within(chats).getByRole("button", { name: "Delete chat" })).toBeVisible();
    expect(savePluginMakerAction).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("plugin-maker-chats:account-a")).toContain(
      "Make a poster skill",
    );
    expect(window.localStorage.getItem("plugin-maker-chats")).toBeNull();

    await user.click(within(chats).getByRole("button", { name: "Delete chat" }));

    expect(within(chats).queryByRole("button", { name: "Make a poster skill" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem("plugin-maker-chats:account-a") ?? "").not.toContain(
      "Make a poster skill",
    );
  });

  it("shows the account presentation history", async () => {
    const accountChats: AccountMakerChat[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        title: "Investor story",
        skillName: "",
        modelId: "anthropic/claude-sonnet-5.5",
        updatedAt: "2026-12-19T12:00:00.000Z",
        messages: [{ id: "m1", role: "user", content: "Investor story" }],
      },
    ];

    render(
      <PluginMakerStudio
        accountChats={accountChats}
        accountId="account-a"
        defaultModelId="anthropic/claude-sonnet-5.5"
        initial={null}
        maker="presentation"
        openRouterReady
        projects={[
          {
            id: "22222222-2222-4222-8222-222222222222",
            title: "Saved deck",
            kind: "presentation",
            platform: "generic",
            updatedLabel: "2026-12-19",
          },
        ]}
        storageMessage={null}
        textModels={models}
      />,
    );

    const chats = await screen.findByRole("navigation", { name: "Chats" });
    expect(await within(chats).findByRole("button", { name: "Investor story" })).toBeVisible();
    const saved = screen.getByRole("navigation", { name: "Saved packages" });
    expect(within(saved).getByRole("link", { name: /Saved deck/ })).toHaveAttribute(
      "href",
      "/presentation-maker/22222222-2222-4222-8222-222222222222",
    );
  });

  it("offers Download HTML for a presentation package", async () => {
    const user = userEvent.setup();
    const project: PluginMakerProject = {
      id: "deck-1",
      title: "Investor Deck",
      kind: "presentation",
      platform: "generic",
      updatedLabel: "just now",
      slug: "investor-deck",
      provider: "openrouter",
      model: "anthropic/claude-sonnet-5.5",
      brief: "A deck",
      summary: "Investor slides.",
      files: [
        {
          path: "slides.md",
          content: "# Hello\n\n---\n\n## Next\n",
        },
        {
          path: "presentation.html",
          content:
            "<!DOCTYPE html><html><body><section class='slide active'>Hi</section></body></html>",
        },
      ],
    };

    render(
      <PluginMakerStudio
        accountId="account-a"
        defaultModelId="anthropic/claude-sonnet-5.5"
        initial={project}
        maker="presentation"
        openRouterReady
        projects={[]}
        storageMessage={null}
        textModels={models}
      />,
    );

    expect(screen.getByRole("button", { name: "Download HTML" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download zip" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Preview" }));
    expect(screen.getByTitle("Presentation preview")).toHaveAttribute(
      "srcdoc",
      expect.stringContaining('id="presentation-navigation-contract"'),
    );
  });

  it("opens the try page with the skill name when a skill package exists", async () => {
    const user = userEvent.setup();
    const { savePluginMakerAction } = await import("@/features/plugin-maker/actions");
    vi.mocked(savePluginMakerAction).mockResolvedValue({
      ok: true,
      projectId: "project-1",
    });
    navigation.push.mockClear();
    const project: PluginMakerProject = {
      id: "project-1",
      title: "Kondor Poster",
      kind: "skill",
      platform: "generic",
      updatedLabel: "just now",
      slug: "kondor-poster",
      provider: "openrouter",
      model: "anthropic/claude-sonnet-5.5",
      brief: "A poster skill",
      summary: "A poster skill.",
      files: [
        {
          path: "skills/poster/SKILL.md",
          content: '---\nname: "Kondor Poster"\n---\n\nDraw the poster.\n',
        },
      ],
    };

    render(
      <PluginMakerStudio
        defaultModelId="anthropic/claude-sonnet-5.5"
        initial={project}
        openRouterReady
        projects={[]}
        storageMessage={null}
        textModels={models}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Try your skill" }));

    await waitFor(() => {
      expect(navigation.push).toHaveBeenCalledWith(
        "/development/try?project=project-1&skill=poster",
      );
    });
  });
});
