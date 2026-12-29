import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownContent } from "@/components/markdown/MarkdownContent";
import { LocaleProvider } from "@/lib/i18n/locale-provider";

describe("Markdown direction", () => {
  it("keeps Latin-first Persian headings and nested lists RTL", () => {
    const { container } = render(<LocaleProvider locale="fa"><MarkdownContent markdown={'## Nazari — برند نظری\n\n- Brand: نظری\n  - رنگ بنفش\n\n1. Gotham برای انگلیسی\n\n> Nazari یک برند است\n\n```js\nconst x = 1;\n```'} /></LocaleProvider>);
    expect(container.firstElementChild).toHaveAttribute("dir", "rtl");
    for (const block of container.querySelectorAll("h2, ul, ol, li, blockquote")) {
      expect(block).not.toHaveAttribute("dir", "auto");
      expect(block).not.toHaveAttribute("dir", "ltr");
    }
    expect(screen.getAllByRole("list")).toHaveLength(3);
    expect(container.querySelector("ul")).toHaveClass("list-outside", "ps-6");
    expect(container.querySelector("pre")).toHaveAttribute("dir", "ltr");
  });
  it("uses RTL for Persian content even in the English interface", () => {
    const { container } = render(<LocaleProvider locale="en"><MarkdownContent markdown="Nazari — برند نظری" /></LocaleProvider>);
    expect(container.firstElementChild).toHaveAttribute("dir", "rtl");
  });
  it("preserves English direction and isolates links", () => {
    const { container } = render(<LocaleProvider locale="en"><MarkdownContent markdown="- [Website](https://example.com)" /></LocaleProvider>);
    expect(container.firstElementChild).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("link")).toHaveAttribute("dir", "auto");
  });
});
