import { mediaFixture } from "../helpers/brand-media";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { statSync } from "node:fs";
import content from "@/assets/nazari/world-content.json";
import media from "@/assets/nazari/world-media.json";
import { LocaleProvider } from "@/lib/i18n/locale-provider";
import { MetaverseWorkspace } from "@/features/brand-world/MetaverseWorkspace";
import { ContentCalendar } from "@/features/brand-world/ContentCalendar";

vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));

it("imports 15 destinations and seven optimized playable clips with local posters", () => {
  expect(content.destinations).toHaveLength(15);
  expect(media.videos).toHaveLength(7);
  for (const asset of [...media.images, ...media.videos]) expect(statSync(`assets/nazari/${asset.file}`).size).toBeGreaterThan(0);
  for (const video of media.videos) {
    expect(statSync(`assets/nazari/${video.poster}`).size).toBeGreaterThan(0);
    expect(video.duration).toBeGreaterThan(0);
    expect(video.bytes).toBeLessThan(video.originalBytes);
  }
});

it("opens destination details and switches to opt-in metaverse videos", () => {
  const { container } = render(<LocaleProvider locale="fa">{mediaFixture(<MetaverseWorkspace brandName="Nazari" destinations={content.destinations} />, true)}</LocaleProvider>);
  fireEvent.click(screen.getByRole("button", { name: /برج ساعت.*معمای پنج حس/ }));
  expect(screen.getByRole("dialog")).toHaveTextContent("مرجع تصویری مقصد");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "فیلم‌ها و روایت‌ها" }));
  const videos = container.querySelectorAll("video");
  expect(videos).toHaveLength(7);
  videos.forEach(video => {
    expect(video).toHaveAttribute("playsinline");
    expect(video).toHaveAttribute("preload", "none");
    expect(video).not.toHaveAttribute("autoplay");
  });
});

it("filters the source calendar and shows the original copy in a detail dialog", () => {
  render(<LocaleProvider locale="fa"><ContentCalendar entries={content.calendar} /></LocaleProvider>);
  expect(content.calendar).toHaveLength(92);
  expect(screen.getByText(/به معنای انتشار خودکار نیستند/)).toBeVisible();
  const entry = content.calendar.find(row => row.copy && row.lane === "post")!;
  fireEvent.change(screen.getByRole("textbox", { name: "جستجو در تقویم" }), { target: { value: entry.title } });
  fireEvent.click(screen.getAllByRole("button", { name: new RegExp(entry.title) })[0]);
  expect(screen.getByRole("dialog").textContent).toContain(entry.copy);
});

it("does not render a different brand's archive when no authorized content is passed", () => {
  const { container } = render(<LocaleProvider locale="fa"><MetaverseWorkspace brandName="Other" destinations={[]} /><ContentCalendar entries={[]} /></LocaleProvider>);
  expect(container.querySelector("video")).toBeNull();
  expect(screen.queryByText("برج ساعت")).toBeNull();
});
