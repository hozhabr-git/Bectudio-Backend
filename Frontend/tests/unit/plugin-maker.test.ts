import { describe, expect, it } from "vitest";
import JSZip from "jszip";

import { buildPluginMakerPrompt } from "@/features/plugin-maker/prompt";
import {
  configuredTextProviders,
  declaredPackageTarget,
  deckIsComplete,
  extractHtmlDocument,
  extractJsonObject,
  htmlSlideCount,
  isBarePackageRequest,
  mergeAccountChats,
  isRtlText,
  packageFromModel,
  mergeUpdatedFiles,
  readLoadedPackage,
  isGenerationConfirm,
  packageIsDue,
  PRESENTATION_REQUEST_PREFIX,
  replyClaimsBuilt,
  pickDefaultProviderId,
  preparePackage,
  presentationPackageFromReply,
  retainPackageContext,
  stampSkillName,
  slidesToHtml,
  splitMakerReply,
  stripMakerPackagePayload,
} from "@/features/plugin-maker/schema";
import { contentMotif, themePresentationHtml } from "@/features/plugin-maker/logo-theme";
import { attachmentKind, isDataDocument, listPackageFolder, readPluginZip } from "@/features/plugin-maker/zip-package";
import { DomainError } from "@/lib/errors";

function zipFile(bytes: Uint8Array, name: string) {
  return new File([bytes as BlobPart], name, { type: "application/zip" });
}

const claudeSkill = {
  title: "Brand Voice Editor",
  summary: "Edits copy into the brand voice.",
  files: {
    "SKILL.md": "# Brand Voice\n\n## Responsibility\n\nEdit copy.\n\n## Scenario\n\nRead the draft, then rewrite it.\n\n## Output\n\nThe revised copy.",
  },
};

describe("plugin maker packages", () => {
  it("reads a fenced JSON package and normalizes the skill name", () => {
    const prepared = packageFromModel({
      kind: "skill",
      platform: "claude",
      raw: `\`\`\`json\n${JSON.stringify(claudeSkill)}\n\`\`\``,
    });

    expect(prepared.slug).toBe("brand-voice-editor");
    expect(prepared.files.find((file) => file.path === "SKILL.md")?.content).toContain(
      "name: brand-voice-editor",
    );
    expect(prepared.files.some((file) => file.path === "README.md")).toBe(true);
  });

  it("keeps every file when the package is longer than 40 files or 200000 characters", () => {
    const files = [
      {
        path: "SKILL.md",
        content:
          "# Large\n\n## Responsibility\n\nHold the notes.\n\n## Scenario\n\nRead them.\n\n## Output\n\nThe notes.\n",
      },
      ...Array.from({ length: 45 }, (_, index) => ({
        path: `references/note-${index}.md`,
        content: "word ".repeat(1_000),
      })),
    ];

    const prepared = preparePackage({
      kind: "skill",
      platform: "generic",
      title: "Large skill",
      files,
    });

    expect(prepared.files.filter((file) => file.path.startsWith("references/"))).toHaveLength(45);
    expect(prepared.files.reduce((sum, file) => sum + file.content.length, 0)).toBeGreaterThan(
      200_000,
    );
  });

  it("writes the skill name into skill frontmatter and browses folders", () => {
    const stamped = stampSkillName(
      [{ path: "skills/calendar/SKILL.md", content: "---\nname: calendar\n---\n\n# Calendar\n" }],
      "Kondor Pharma",
    );
    expect(stamped[0]?.content).toContain('name: "Kondor Pharma"');

    const listing = listPackageFolder(
      [
        { path: "SKILL.md" },
        { path: "README.md" },
        { path: "assets/dr.png" },
        { path: "references/content-calendar-playbook.md" },
        { path: "references/sample-image/README.md" },
      ],
      "",
    );
    expect(listing.folders.map((folder) => folder.name)).toEqual(["assets", "references"]);
    expect(listing.files.map((file) => file.path)).toEqual(["README.md", "SKILL.md"]);
    const inside = listPackageFolder(
      [
        { path: "references/content-calendar-playbook.md" },
        { path: "references/sample-image/README.md" },
      ],
      "references",
    );
    expect(inside.folders.map((folder) => folder.path)).toEqual(["references/sample-image"]);
    expect(inside.files.map((file) => file.path)).toEqual(["references/content-calendar-playbook.md"]);
    expect(attachmentKind("brief.docx")).toBe("asset");
    expect(isDataDocument("notes.pdf")).toBe(true);
  });

  it("rejects paths that leave the package", () => {
    expect(() =>
      preparePackage({
        kind: "skill",
        platform: "claude",
        title: "Safe skill",
        files: [{ path: "../SKILL.md", content: "nope" }],
      }),
    ).toThrow(DomainError);
  });

  it("requires a Claude plugin manifest and nested skill", () => {
    expect(() =>
      preparePackage({
        kind: "plugin",
        platform: "claude",
        title: "Review plugin",
        files: [{ path: "SKILL.md", content: "# Review" }],
      }),
    ).toThrow(/plugin\.json/);

    const prepared = preparePackage({
      kind: "plugin",
      platform: "claude",
      title: "Review plugin",
      files: [
        {
          path: ".claude-plugin/plugin.json",
          content: JSON.stringify({ description: "Reviews drafts." }),
        },
        {
          path: "skills/review-plugin/SKILL.md",
          content: "# Review\n\n## Responsibility\n\nReview.\n\n## Scenario\n\nCheck the draft.\n\n## Output\n\nNotes.",
        },
        {
          path: "commands/review-plugin.md",
          content: "---\ndescription: Review a draft.\n---\n\nFollow the skill.\n",
        },
      ],
    });

    const manifest = prepared.files.find(
      (file) => file.path === ".claude-plugin/plugin.json",
    );
    expect(JSON.parse(manifest?.content ?? "{}")).toMatchObject({
      name: "review-plugin",
      version: "0.1.0",
    });
  });

  it("requires GPT plugin instructions and builds a Codex skill", () => {
    const prepared = packageFromModel({
      kind: "plugin",
      platform: "gpt",
      raw: JSON.stringify({
        title: "Offer writer",
        summary: "Writes an offer.",
        files: [
          { path: "SKILL.md", content: "# Offer\n\n## Responsibility\n\nWrite.\n\n## Scenario\n\nAsk for the product.\n\n## Output\n\nThe offer." },
          { path: "agents/openai.yaml", content: "interface:\n  display_name: Offer writer\n  short_description: Writes an offer.\n  default_prompt: Write an offer.\n" },
          { path: "custom-gpt/instructions.md", content: "You write offers from the product facts the user supplies." },
        ],
      }),
    });

    expect(prepared.files.map((file) => file.path)).toEqual(
      expect.arrayContaining([
        "SKILL.md",
        "agents/openai.yaml",
        "custom-gpt/instructions.md",
        "README.md",
      ]),
    );
  });

  it("rebuilds presentation html from slides and escapes markup", () => {
    const prepared = preparePackage({
      kind: "presentation",
      platform: "generic",
      title: "Launch story",
      files: [
        {
          path: "slides.md",
          content: "---\nmarp: true\n---\n\n# Launch\n\n- One idea\n\n---\n\n## Proof\n\n<script>alert(1)</script>\n",
        },
      ],
    });
    const html = prepared.files.find((file) => file.path === "presentation.html")?.content ?? "";

    expect(html).toContain("<h1>Launch</h1>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("ArrowRight");
    expect(html).toContain('event.key === "ArrowRight" ? next : previous');
    expect(html).toContain('.nav [data-prev]{order:-1!important}');
    expect(html).toContain('.nav [data-next]{order:1!important}');
    expect(html).toContain('class="draw"');
    expect(slidesToHtml("# Title", "Title")).toContain("<h1>Title</h1>");
    expect(slidesToHtml("# Title", "Title")).not.toContain("Vazirmatn");
  });

  it("sets Persian slides right to left in Vazirmatn", () => {
    const html = slidesToHtml("# معرفی\n\nیک ایده", "معرفی");

    expect(html).toContain('dir="rtl"');
    expect(html).toContain("Vazirmatn");
    expect(html).toContain("data:font/woff2;base64,");
  });

  it("puts the logo on every slide and paints the drawings with the logo colors", () => {
    const html = themePresentationHtml(
      `<!DOCTYPE html><html><head></head><body><section class="slide"><h1>One</h1><svg><path class="draw" d="M0 0 L 10 10" /></svg></section><section class="slide"><h1>Two</h1></section></body></html>`,
      { src: "data:image/png;base64,aaaa", ink: "#112233", accent: "#aa5500", paper: "#f6efe6" },
    );

    expect(html.match(/class="brand-logo"/g)).toHaveLength(2);
    expect(html).toContain("data:image/png;base64,aaaa");
    expect(html).toContain("--logo-ink:#112233");
    expect(html).toContain("--logo-accent:#aa5500");
    expect(html).toContain("stroke:var(--logo-ink)!important");
    expect(html).toContain('class="motif"');
    expect(html).toContain("--user-color:#aa5500");
  });

  it("draws each slide from its own words and keeps the same motion", () => {
    const launch = contentMotif("Launch the offer");
    const proof = contentMotif("Proof from the pilot");

    expect(launch).toContain('class="motif"');
    expect(launch).toContain('class="draw user"');
    expect(launch).toContain('class="draw accent"');
    expect(launch).not.toBe(proof);
    expect(contentMotif("Launch the offer")).toBe(launch);

    const deck = slidesToHtml("# Launch the offer\n\n---\n\n## Proof from the pilot", "Deck");
    expect(deck.match(/class="motif"/g)).toHaveLength(2);
    expect(deck).toContain("animation-delay: 0.18s");
    expect(deck).toContain("animation-delay: 0.36s");
  });

  it("keeps a model-written presentation instead of the plain slide template", () => {
    const authored = `<!DOCTYPE html>
<html><body>
<svg><path class="draw" d="M10 10 L 80 40 L 20 70" /></svg>
<script>document.addEventListener("keydown", (event) => { if (event.key === "ArrowRight") event.preventDefault(); });</script>
</body></html>`;
    const prepared = preparePackage({
      kind: "presentation",
      platform: "generic",
      title: "Launch story",
      files: [
        { path: "slides.md", content: "# Launch\n\n---\n\n## Proof\n" },
        { path: "presentation.html", content: authored },
      ],
    });
    const html = prepared.files.find((file) => file.path === "presentation.html")?.content ?? "";

    expect(html).toContain("M10 10 L 80 40 L 20 70");
    expect(html).not.toContain("M8 48 C 120 8");
    expect(html).toContain('id="presentation-navigation-contract"');
    expect(html).toContain('event.key === "ArrowRight" ? next : previous');
  });

  it("keeps presentation controls left-to-right in authored RTL decks", () => {
    const prepared = preparePackage({
      kind: "presentation",
      platform: "generic",
      title: "معرفی",
      files: [
        { path: "slides.md", content: "# معرفی" },
        {
          path: "presentation.html",
          content: `<!DOCTYPE html><html dir="rtl"><head></head><body><main class="slide">معرفی</main><div class="nav"><button data-prev>←</button><button data-next>→</button></div></body></html>`,
        },
      ],
    });
    const html = prepared.files.find((file) => file.path === "presentation.html")?.content ?? "";

    expect(html).toContain(".nav{direction:ltr!important}");
    expect(html).toContain('previous.style.setProperty("order", "-1", "important")');
    expect(html).toContain('next.style.setProperty("order", "1", "important")');
    expect(html).toContain('previous.parentElement.style.setProperty("direction", "ltr", "important")');
    expect(html.match(/id="presentation-navigation-contract"/g)).toHaveLength(1);
  });

  it("assembles a presentation from HTML when the JSON package is broken", () => {
    const raw = `Here is the deck.
<!DOCTYPE html>
<html><head><title>Launch story</title></head><body>
<section class="slide"><h1>Launch</h1><svg><path d="M10 10 L 80 40" /></svg></section>
</body></html>`;
    const prepared = presentationPackageFromReply({ raw, platform: "generic" });
    const html = prepared?.files.find((file) => file.path === "presentation.html")?.content ?? "";

    expect(html).toContain("M10 10 L 80 40");
    expect(html).not.toContain("M8 48 C 120 8");
    expect(prepared?.files.some((file) => file.path === "slides.md")).toBe(true);
  });

  it("rejects a cut-off deck and keeps the slides the model left out", () => {
    const partial = `<!DOCTYPE html><html><body><section class="slide"><h1>One</h1></section>`;
    expect(extractHtmlDocument(partial)).toBeNull();
    expect(deckIsComplete(partial)).toBe(false);

    const slides = "# One\n\n---\n\n## Two\n\n---\n\n## Three\n";
    const previousHtml = `<!DOCTYPE html><html><body>
<section class="slide"><h1>One</h1></section>
<section class="slide"><h2>Two</h2></section>
<section class="slide"><h2>Three</h2></section>
</body></html>`;
    const nextHtml = `<!DOCTYPE html><html><body><section class="slide"><h1>One</h1></section></body></html>`;
    const merged = mergeUpdatedFiles(
      [
        { path: "slides.md", content: slides },
        { path: "presentation.html", content: previousHtml },
      ],
      [
        { path: "slides.md", content: slides },
        { path: "presentation.html", content: nextHtml },
      ],
    );
    const html = merged.find((file) => file.path === "presentation.html")?.content ?? "";

    expect(htmlSlideCount(html)).toBe(3);
    expect(html).toContain("Three");
    expect(deckIsComplete(JSON.stringify({
      files: [
        { path: "slides.md", content: slides },
        { path: "presentation.html", content: html },
      ],
    }))).toBe(true);
  });

  it("uses the same account history in every browser", () => {
    const merged = mergeAccountChats(
      [{ id: "server", updatedAt: "2026-12-19T10:00:00.000Z", title: "Server deck" }],
      [
        { id: "server", updatedAt: "2026-12-19T09:00:00.000Z", title: "Old local" },
        { id: "local", updatedAt: "2026-12-19T11:00:00.000Z", title: "This browser" },
      ],
    );

    expect(merged.map((chat) => chat.id)).toEqual(["local", "server"]);
    expect(merged[1]?.title).toBe("Server deck");
  });

  it("keeps the current package in context after the chat window moves on", () => {
    const older = Array.from({ length: 20 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `note ${index}`,
    }));
    older[1] = {
      role: "assistant",
      content: 'Current generic presentation "Launch". When asked to change it, return the full updated package.',
    };
    const kept = retainPackageContext([...older, { role: "user", content: "Add the drawing." }]);

    expect(kept.some((message) => message.content.includes("return the full updated package"))).toBe(true);
    expect(kept.at(-1)?.content).toBe("Add the drawing.");
  });

  it("reads a zipped skill so the chat can update it", async () => {
    const zip = new JSZip();
    zip.file(
      "review-skill/SKILL.md",
      "---\nname: review\ndescription: Reviews a line.\n---\n\n# Review\n\n## Responsibility\n\nReview the line.\n",
    );
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = zipFile(bytes, "review-skill.zip");
    const loaded = await readPluginZip(file);

    expect(loaded.kind).toBe("skill");
    expect(loaded.files.some((item) => item.path === "SKILL.md")).toBe(true);
    expect(loaded.files.some((item) => item.path.startsWith("review-skill/"))).toBe(false);
  });

  it("keeps images and references from a zip and rejects files over 300 MB", async () => {
    const zip = new JSZip();
    zip.file(
      "review-skill/SKILL.md",
      "---\nname: review\ndescription: Reviews a line.\n---\n\n# Review\n\n## Responsibility\n\nReview the line.\n",
    );
    zip.file("review-skill/references/tone.md", "# Tone\n\nBe brief.\n");
    zip.file("review-skill/assets/logo.png", new Uint8Array([137, 80, 78, 71]));
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = zipFile(bytes, "review-skill.zip");
    const loaded = await readPluginZip(file);

    expect(loaded.files.some((item) => item.path === "references/tone.md")).toBe(true);
    expect(loaded.assets.map((asset) => asset.path)).toContain("assets/logo.png");
    expect(loaded.assets.find((asset) => asset.path === "assets/logo.png")?.bytes[0]).toBe(137);

    const alpha = new JSZip();
    alpha.file("skills/alpha/SKILL.md", "# Alpha\n\n## Responsibility\n\nReview.\n");
    alpha.file("skills/beta/SKILL.md", "# Beta\n\n## Responsibility\n\nWrite.\n");
    alpha.file("references/guide.md", "# Guide\n\nUse the brand voice.\n");
    alpha.file(
      ".claude-plugin/plugin.json",
      JSON.stringify({ name: "studio-a", description: "A studio.", version: "1.0.0" }),
    );
    const bundle = new JSZip();
    bundle.file("studio-a.zip", await alpha.generateAsync({ type: "uint8array" }));
    const bundleBytes = await bundle.generateAsync({ type: "uint8array" });
    const bundleFile = zipFile(bundleBytes, "kondor-studio.zip");
    const packed = await readPluginZip(bundleFile);

    expect(packed.kind).toBe("plugin");
    expect(packed.platform).toBe("claude");
    expect(packed.files.map((item) => item.path)).toEqual(
      expect.arrayContaining([
        "studio-a/skills/alpha/SKILL.md",
        "studio-a/skills/beta/SKILL.md",
        "studio-a/references/guide.md",
      ]),
    );

    const oversized = new File([new Uint8Array(1)], "huge.zip", { type: "application/zip" });
    Object.defineProperty(oversized, "size", { value: 300 * 1024 * 1024 + 1 });
    await expect(readPluginZip(oversized)).rejects.toThrow(/300 MB/);
  });

  it("keeps ordinary chat text and lifts a package out of a json fence", () => {
    expect(splitMakerReply("We can talk about the audience first.")).toEqual({
      text: "We can talk about the audience first.",
      packageRaw: null,
    });

    const raw = `Here is the skill.\n\n\`\`\`json\n${JSON.stringify({
      kind: "plugin",
      platform: "claude",
      title: "Review plugin",
      summary: "Reviews a line.",
      files: { "SKILL.md": "# Review" },
    })}\n\`\`\``;
    const split = splitMakerReply(raw);

    expect(split.text).toBe("Here is the skill.");
    expect(declaredPackageTarget(split.packageRaw ?? "")).toEqual({
      kind: "plugin",
      platform: "claude",
    });
  });

  it("strips truncated package JSON and HTML from chat replies", () => {
    const dumped =
      "لوگو موقت گذاشتم.\n\n```json\n{\"kind\":\"presentation\",\"title\":\"Deck\",\"files\":[{\"path\":\"presentation.html\",\"content\":\"<!DOCTYPE html>";
    expect(stripMakerPackagePayload(dumped)).toBe("لوگو موقت گذاشتم.");
    expect(
      stripMakerPackagePayload(
        'Ready.\n<!DOCTYPE html>\n<html><body>deck</body></html>',
      ),
    ).toBe("Ready.");
  });

  it("extracts a JSON object wrapped in prose", () => {
    expect(extractJsonObject('Here you go {"title":"A"} thanks')).toEqual({ title: "A" });
  });
});

describe("plugin maker providers", () => {
  it("lists only providers with keys and defaults to OpenRouter", () => {
    const env = {
      OPENROUTER_API_KEY: "router",
      OPENAI_API_KEY: "openai",
      ANTHROPIC_API_KEY: "",
      LLM_PROVIDER: "openrouter",
    };
    const available = configuredTextProviders(env);

    expect(available.map((provider) => provider.id)).toEqual(["openrouter", "openai"]);
    expect(pickDefaultProviderId(available.map((provider) => provider.id), env)).toBe(
      "openrouter",
    );
  });

  it("uses another configured provider when OpenRouter has no key", () => {
    const env = { OPENAI_API_KEY: "openai", PLUGIN_MAKER_PROVIDER: "openai" };
    const available = configuredTextProviders(env);

    expect(available.map((provider) => provider.id)).toEqual(["openai"]);
    expect(pickDefaultProviderId(available.map((provider) => provider.id), env)).toBe(
      "openai",
    );
  });

  it("asks one question at a time and waits for a yes before it writes", () => {
    expect(isBarePackageRequest("i wanna a skill")).toBe(true);
    expect(isBarePackageRequest("یک اسکیل می‌خوام")).toBe(true);
    expect(isBarePackageRequest("Make a skill that reviews pull requests.")).toBe(false);
    expect(isRtlText("یک اسکیل برای ریویو")).toBe(true);

    const questions = [
      "Who is it for?",
      "What should it do, step by step?",
      "What must the finished work include?",
      "Which references, examples, or images should it use?",
    ];
    const messages: { role: string; content: string }[] = [
      { role: "user", content: "Make a skill that reviews pull requests." },
    ];
    expect(packageIsDue(messages)).toBe(false);
    for (const [index, question] of questions.entries()) {
      messages.push({ role: "assistant", content: question });
      messages.push({ role: "user", content: `Answer ${index + 1}` });
      expect(packageIsDue(messages)).toBe(false);
    }
    messages.push({ role: "assistant", content: "Should I generate it now?" });
    messages.push({ role: "user", content: "yes" });
    expect(packageIsDue(messages)).toBe(true);
    expect(
      packageIsDue([
        { role: "user", content: "یک اسکیل برای ریویو می‌خوام" },
        { role: "assistant", content: "می‌خوای الان ایجادش کنم؟" },
        { role: "user", content: "آره حتما" },
      ]),
    ).toBe(true);
    expect(
      packageIsDue([
        { role: "user", content: "Make a review skill" },
        { role: "assistant", content: "Should I create it now?" },
        { role: "user", content: "yes please generate it" },
      ]),
    ).toBe(true);
    expect(isGenerationConfirm("تایید")).toBe(true);
    expect(isGenerationConfirm("تایید شد")).toBe(true);
    expect(isGenerationConfirm("تایید\n\nAttached assets/logo.png.")).toBe(true);
    expect(
      packageIsDue([
        { role: "user", content: "این لوگو توی همه جنریشن‌ها بیاد" },
        {
          role: "assistant",
          content: "لوگو را ثبت کردم.\n\nبسازمش؟",
        },
        { role: "user", content: "تایید" },
      ]),
    ).toBe(true);
    expect(replyClaimsBuilt("ساختم: یک اسکیل عمومی برای طراحان.")).toBe(true);
    expect(
      replyClaimsBuilt(
        "پرزنتیشن ۵ اسلایدی آماده شد. فایل لوگو نرسید، پس نشانی ساده گذاشتم.",
      ),
    ).toBe(true);
    expect(
      packageIsDue([
        { role: "assistant", content: "پنج اسلاید پیشنهادی من. بسازمش؟" },
        { role: "user", content: `${PRESENTATION_REQUEST_PREFIX}\n\nبسازش` },
      ]),
    ).toBe(true);
    expect(
      packageIsDue([
        {
          role: "assistant",
          content: "ارائه ۵ اسلایدی برای سرمایه‌گذاران آماده شد.",
        },
        { role: "user", content: `${PRESENTATION_REQUEST_PREFIX}\n\nتایید` },
      ]),
    ).toBe(true);
  });

  it("keeps a plugin's other files when an update returns one file", () => {
    const loaded = {
      role: "assistant" as const,
      content: [
        'Current claude plugin "Review". When asked to change it, return the full updated package, including the reference files.',
        "",
        "## .claude-plugin/plugin.json",
        '{"name":"review","description":"Review.","version":"0.1.0"}',
        "",
        "## skills/review/SKILL.md",
        "---\nname: review\n---\n\n# Review\n",
        "",
        "## commands/review.md",
        "Review the line.\n$ARGUMENTS\n",
      ].join("\n"),
    };
    const read = readLoadedPackage([loaded]);
    expect(read?.kind).toBe("plugin");
    expect(read?.platform).toBe("claude");
    expect(read?.files.map((file) => file.path)).toEqual([
      ".claude-plugin/plugin.json",
      "skills/review/SKILL.md",
      "commands/review.md",
    ]);
    const merged = mergeUpdatedFiles(read?.files ?? [], [
      { path: "skills/review/SKILL.md", content: "---\nname: review\n---\n\n# Review harder\n" },
    ]);
    expect(merged).toHaveLength(3);
    const prepared = packageFromModel({
      kind: "plugin",
      platform: "claude",
      raw: JSON.stringify({
        title: "Review",
        summary: "Reviews a line.",
        files: [{ path: "skills/review/SKILL.md", content: merged[1]?.content }],
      }),
      priorFiles: read?.files,
    });
    expect(prepared.files.map((file) => file.path)).toEqual(
      expect.arrayContaining([
        ".claude-plugin/plugin.json",
        "skills/review/SKILL.md",
        "commands/review.md",
      ]),
    );
    expect(prepared.files.find((file) => file.path === "skills/review/SKILL.md")?.content).toContain(
      "Review harder",
    );
  });

  it("keeps talking about a package that already exists", () => {
    const loaded = {
      role: "assistant",
      content:
        'Current generic skill "Review". When asked to change it, return the full updated package.',
    };
    expect(
      packageIsDue([loaded, { role: "user", content: "Add a reference about tone." }]),
    ).toBe(true);
    expect(
      packageIsDue([loaded, { role: "user", content: "لحن را عوض کن" }]),
    ).toBe(true);
    expect(
      packageIsDue([loaded, { role: "user", content: "What does the review skill check?" }]),
    ).toBe(false);
    expect(
      packageIsDue([loaded, { role: "user", content: "این اسکیل چه کار می‌کند؟" }]),
    ).toBe(false);
    expect(
      packageIsDue([
        loaded,
        { role: "user", content: "Make the background blue and keep the logo." },
      ]),
    ).toBe(true);
    expect(packageIsDue([loaded, { role: "user", content: "yes" }])).toBe(true);
    expect(
      packageIsDue([
        { role: "user", content: "یک اسکیل می‌خوام" },
        { role: "assistant", content: "چه اسکیل، پلاگین، یا ارائه‌ای می‌خواهی؟" },
        { role: "user", content: "بله" },
      ]),
    ).toBe(false);
  });

  it("asks the model for the files that platform expects", () => {
    const prompt = buildPluginMakerPrompt({
      kind: "plugin",
      platform: "claude",
      brief: "A plugin that reviews a campaign line before it is published.",
    });

    expect(prompt).toContain(".claude-plugin/plugin.json");
    expect(prompt).toContain("SKILL.md");
    expect(prompt).not.toContain("/plugin-maker");
  });
});
