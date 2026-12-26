import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";

import { creativeBriefSectionDefinitions, type CreativeBriefSection } from "@/features/campaign-studio/creative-ideation/types";

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 54;
const RTL_PATTERN = /[\u0590-\u08ff]/;

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(""); continue; }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(next, size) > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export async function createCreativeBriefPdf({
  campaignName,
  sections,
}: {
  campaignName: string;
  sections: CreativeBriefSection[];
}) {
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const fontRoot = join(process.cwd(), "node_modules", "vazirmatn", "fonts", "ttf");
  const [regularBytes, boldBytes] = await Promise.all([
    readFile(join(fontRoot, "Vazirmatn-Regular.ttf")),
    readFile(join(fontRoot, "Vazirmatn-SemiBold.ttf")),
  ]);
  const regular = await document.embedFont(Uint8Array.from(regularBytes), { subset: true });
  const bold = await document.embedFont(Uint8Array.from(boldBytes), { subset: true });
  document.setTitle(`Creative Brief — ${campaignName}`);

  let page = document.addPage(A4);
  let y = A4[1] - MARGIN;
  const contentWidth = A4[0] - MARGIN * 2;

  const ensure = (height: number) => {
    if (y - height >= MARGIN) return;
    page = document.addPage(A4);
    y = A4[1] - MARGIN;
  };
  const drawLines = (lines: string[], font: PDFFont, size: number, lineHeight: number, color = rgb(0.13, 0.13, 0.15)) => {
    for (const line of lines) {
      ensure(lineHeight);
      const rtl = RTL_PATTERN.test(line);
      const width = font.widthOfTextAtSize(line, size);
      page.drawText(line, {
        x: rtl ? A4[0] - MARGIN - width : MARGIN,
        y: y - size,
        size,
        font,
        color,
      });
      y -= lineHeight;
    }
  };

  drawLines(wrap("Creative Brief", bold, 24, contentWidth), bold, 24, 34);
  y -= 4;

  for (const definition of creativeBriefSectionDefinitions) {
    const section = sections.find((candidate) => candidate.key === definition.key);
    if (!section?.content.trim()) continue;
    ensure(64);
    y -= 14;
    drawLines(wrap(definition.label, bold, 15, contentWidth), bold, 15, 23);
    y -= 3;
    drawLines(wrap(section.content.trim(), regular, 11, contentWidth), regular, 11, 18, rgb(0.25, 0.25, 0.29));

  }

  return new Uint8Array(await document.save());
}
