import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/agents/brain/actions", () => ({
  deleteBrainSessionAction: vi.fn(), generateBrandBrainImageAction: vi.fn(),
  loadBrainSessionAction: vi.fn(), resolveBrandBrainImageUrlsAction: vi.fn(),
}));
vi.mock("@/lib/i18n/locale-provider", () => ({ useI18n: () => ({ locale: "fa", t: (key: string) => key }) }));
vi.mock("@/features/questionnaire/components/QuestionVoiceControl", () => ({
  QuestionVoiceControl: (props: {
    onStart: () => void;
    onActiveChange: (active: boolean) => void;
    onTranscript: (text: string) => void;
  }) => <>
    <button type="button" onClick={() => { props.onStart(); props.onActiveChange(true); }}>Start test voice</button>
    <button type="button" onClick={() => { props.onTranscript("پیام صوتی برند"); props.onActiveChange(false); }}>Finish test voice</button>
  </>,
}));

import { BrainChat } from "@/features/agents/brain/components/BrainChat";

const request = vi.fn();
function streamedReply() {
  return new Response([
    JSON.stringify({ type: "delta", text: "پاسخ برند" }),
    JSON.stringify({ type: "done", runId: "saved", sources: [] }),
  ].join("\n"), { headers: { "Content-Type": "application/x-ndjson" } });
}
function composer() {
  render(<BrainChat access={{ brandId: "brand", brandName: "نظری", membershipRole: "OWNER", planName: "ADVANCED" }} />);
  return screen.getByRole("textbox", { name: "پیام به مغز برند" });
}

beforeEach(() => {
  sessionStorage.clear();
  request.mockReset().mockImplementation(async () => streamedReply());
  vi.stubGlobal("fetch", request);
});
afterEach(() => vi.unstubAllGlobals());

describe("Brain chat composer", () => {
  it("sends typed text with Enter through the streaming server endpoint", async () => {
    const input = composer();
    fireEvent.change(input, { target: { value: "رنگ برند چیست؟" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("پاسخ برند");
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("/api/brain/stream", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(request.mock.calls[0][1].body).prompt).toBe("رنگ برند چیست؟");
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("enterKeyHint", "send");
  });
  it("keeps Shift+Enter for new lines and does not send while composing or holding Enter", () => {
    const input = composer();
    fireEvent.change(input, { target: { value: "پیش‌نویس" } });
    expect(fireEvent.keyDown(input, { key: "Enter", shiftKey: true })).toBe(true);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    fireEvent.keyDown(input, { key: "Enter", repeat: true });
    expect(request).not.toHaveBeenCalled();
    expect(input).toHaveValue("پیش‌نویس");
  });
  it("waits for dictation to finish, focuses the transcript and sends it with Enter", async () => {
    const input = composer();
    fireEvent.change(input, { target: { value: "یادداشت:" } });
    const start = screen.getByRole("button", { name: "Start test voice" });
    start.focus();
    fireEvent.click(start);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Finish test voice" }));
    expect(input).toHaveValue("یادداشت: پیام صوتی برند");
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("پاسخ برند");
    expect(JSON.parse(request.mock.calls[0][1].body).prompt).toBe("یادداشت: پیام صوتی برند");
  });
  it("focuses the composer after file import and sends the attachment with Enter", async () => {
    request.mockImplementationOnce(async () => Response.json({ name: "brand.txt", text: "متن پیوست" }));
    const input = composer();
    const fileInput = input.closest("form")!.querySelector('input[type="file"]')!;
    fireEvent.change(fileInput, { target: { files: [new File(["متن پیوست"], "brand.txt", { type: "text/plain" })] } });
    await screen.findByText("brand.txt");
    await waitFor(() => expect(input).toHaveFocus());
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByText("پاسخ برند");
    expect(request.mock.calls[0][0]).toBe("/api/brain/import/brand");
    expect(request.mock.calls[1][0]).toBe("/api/brain/stream");
    expect(JSON.parse(request.mock.calls[1][1].body)).toMatchObject({ attachment: { name: "brand.txt", content: "متن پیوست" } });
  });
});
