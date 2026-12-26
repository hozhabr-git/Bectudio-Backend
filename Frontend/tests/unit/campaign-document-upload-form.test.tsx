import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { actionState, submitAction } = vi.hoisted(() => ({
  actionState: {
    current: { status: "idle" as "idle" | "error", message: "" },
  },
  submitAction: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useActionState: vi.fn(() => [actionState.current, submitAction]),
  };
});

vi.mock("@/features/campaign-studio/actions", () => ({
  uploadCampaignPilotDocumentAction: vi.fn(),
}));

import { CampaignDocumentUploadForm } from "@/features/campaign-studio/components/CampaignDocumentUploadForm";

const CAMPAIGN_ID = "33333333-3333-4333-8333-333333333333";

function renderForm() {
  return render(
    <CampaignDocumentUploadForm
      campaignId={CAMPAIGN_ID}
      documentSlug="client-brief"
      mode="replacement"
      submitLabel="Upload PDF"
    />,
  );
}

function selectFile(file: File) {
  fireEvent.change(screen.getByLabelText("PDF file"), {
    target: { files: [file] },
  });
}

function formFor(button: HTMLElement) {
  const form = button.closest("form");
  if (!(form instanceof HTMLFormElement)) throw new Error("Expected upload form");
  return form;
}

beforeEach(() => {
  actionState.current = { status: "idle", message: "" };
  submitAction.mockClear();
});

describe("Campaign document upload form", () => {
  it("shows a missing-file error inline without submitting", () => {
    renderForm();

    fireEvent.submit(formFor(screen.getByRole("button", { name: "Upload PDF" })));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a PDF file to upload.",
    );
    expect(submitAction).not.toHaveBeenCalled();
  });

  it("shows invalid and oversized PDF errors inline", () => {
    renderForm();

    selectFile(new File(["not a PDF"], "brief.txt", { type: "text/plain" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a valid PDF file.",
    );

    selectFile(
      new File(
        [new Uint8Array(10 * 1024 * 1024 + 1)],
        "brief.pdf",
        { type: "application/pdf" },
      ),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "PDF must be 10 MB or smaller.",
    );
  });

  it("keeps an expected server validation error inline", () => {
    actionState.current = {
      status: "error",
      message: "Choose a valid PDF file.",
    };

    expect(() => renderForm()).not.toThrow();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a valid PDF file.",
    );
  });

  it("disables duplicate submission while a valid PDF upload is pending", async () => {
    submitAction.mockImplementation(() => new Promise(() => {}));
    renderForm();
    selectFile(
      new File(["%PDF-1.7\n%%EOF"], "brief.pdf", {
        type: "application/pdf",
      }),
    );

    const submitButton = screen.getByRole("button", {
      name: "Upload PDF",
    });
    fireEvent.submit(formFor(submitButton));

    await waitFor(() => expect(submitButton).toBeDisabled());
    fireEvent.submit(formFor(submitButton));
    expect(submitAction).toHaveBeenCalledTimes(1);
  });
});
