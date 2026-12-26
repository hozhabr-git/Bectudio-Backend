import type {
  CanonicalPresentation,
  CanonicalPresentationVersionIdentity,
} from "@/features/campaign-studio/proposal-builder/presentation-contract";
import type { PresentationTemplate } from "@/features/campaign-studio/proposal-builder/presentation-template-contract";

export type PresentationRendererInput = {
  presentation: CanonicalPresentation;
  template: PresentationTemplate;
};

export type PresentationRendererOutputMetadata = {
  presentationVersion: CanonicalPresentationVersionIdentity;
  rendererVersion: string;
  artifactHash: string;
  byteLength: number;
  generatedAt: string;
};

export type HtmlPresentationRendererOutput =
  PresentationRendererOutputMetadata & {
    format: "HTML";
    mimeType: "text/html";
  };

export type PptxPresentationRendererOutput =
  PresentationRendererOutputMetadata & {
    format: "PPTX";
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  };

export interface PresentationRenderer<
  TOutput extends PresentationRendererOutputMetadata,
> {
  render(input: PresentationRendererInput): Promise<TOutput>;
}

export type HtmlPresentationRenderer =
  PresentationRenderer<HtmlPresentationRendererOutput>;

export type PptxPresentationRenderer =
  PresentationRenderer<PptxPresentationRendererOutput>;
