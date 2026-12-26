import "server-only";

import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";

export type CreativeStrategyDocxSection = {
  label: string;
  title: string | null;
  content: string;
};

export async function createCreativeStrategyDocx(input: {
  campaignName: string;
  sections: CreativeStrategyDocxSection[];
}) {
  const document = new Document({
    title: `${input.campaignName} — Creative Strategy`,
    subject: "Human-approved Stage 5 campaign knowledge",
    sections: [{
      children: [
        new Paragraph({
          text: input.campaignName,
          heading: HeadingLevel.TITLE,
        }),
        new Paragraph({
          children: [new TextRun({ text: "Creative Strategy — Approved", bold: true })],
          spacing: { after: 320 },
        }),
        ...input.sections.flatMap((section) => [
          new Paragraph({
            text: section.title?.trim()
              ? `${section.label} — ${section.title.trim()}`
              : section.label,
            heading: HeadingLevel.HEADING_1,
          }),
          ...section.content
            .split(/\r?\n/)
            .filter((line) => line.trim())
            .map((line) => new Paragraph({ text: line.trim() })),
        ]),
      ],
    }],
  });
  return new Uint8Array(await Packer.toBuffer(document));
}
