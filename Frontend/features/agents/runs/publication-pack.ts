import "server-only";

import fs from "node:fs";

import fontkit from "@pdf-lib/fontkit";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { readLlmModel } from "@/lib/llm/config";
import type { PublicationBrochure } from "@/features/agents/runs/skills-preparing-prompt/publication";

const DEJAVU = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf";

function xml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function embedBrochureFont(pdf: PDFDocument) {
  if (!fs.existsSync(DEJAVU)) return pdf.embedFont(StandardFonts.Helvetica);
  pdf.registerFontkit(fontkit);
  const file = fs.readFileSync(DEJAVU);
  const bytes = Uint8Array.from(file);
  return pdf.embedFont(bytes, { subset: true });
}

function pdfSafe(text: string, unicode: boolean) {
  const value = text.replace(/\s+/g, " ").trim();
  if (unicode) return value;
  return value.replace(/[^\x20-\x7e]/g, " ");
}

/** A4 brochure page: coordinated image plus real text, not outlined type. */
function isJpeg(bytes: Buffer) {
  return bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
}

function isPng(bytes: Buffer) {
  return bytes.subarray(0, 4).toString("hex") === "89504e47";
}

export async function buildPrintBrochurePdf({
  brochure,
  imagePng,
  imageBytes,
}: {
  brochure: PublicationBrochure;
  imagePng?: Buffer;
  imageBytes?: Buffer;
}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const unicode = fs.existsSync(DEJAVU);
  const font = await embedBrochureFont(pdf);
  const page = pdf.addPage([595.28, 841.89]);
  const title = pdfSafe(brochure.title, unicode).slice(0, 180);
  const body = pdfSafe(brochure.body, unicode).slice(0, 900);
  page.drawText(title || "Brochure", {
    x: 48,
    y: 780,
    size: 22,
    font,
    color: rgb(0.05, 0.1, 0.24),
  });
  const picture = imageBytes ?? imagePng;
  if (picture && picture.length > 8 && (isJpeg(picture) || isPng(picture))) {
    const image = isJpeg(picture)
      ? await pdf.embedJpg(Uint8Array.from(picture))
      : await pdf.embedPng(Uint8Array.from(picture));
    const width = 500;
    const height = Math.min(360, (image.height / image.width) * width);
    page.drawImage(image, { x: 48, y: 400, width, height });
  }
  const lines = body.match(/.{1,80}/g) ?? [];
  lines.slice(0, 12).forEach((line, index) => {
    page.drawText(line, {
      x: 48,
      y: 360 - index * 16,
      size: 11,
      font,
      color: rgb(0.1, 0.12, 0.16),
    });
  });
  pdf.setTitle(title || "Brochure");
  pdf.setProducer("Bextudio publication");
  pdf.setLanguage("fa-IR");
  return Buffer.from(await pdf.save());
}

function slideXml(title: string, body: string) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
    <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="457200" y="274320"/><a:ext cx="8229600" cy="1005840"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
      <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="3200" dirty="0"/><a:t>${xml(title)}</a:t></a:r></a:p></p:txBody>
    </p:sp>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="457200" y="1371600"/><a:ext cx="8229600" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
      <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1800" dirty="0"/><a:t>${xml(body)}</a:t></a:r></a:p></p:txBody>
    </p:sp>
  </p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

/** PowerPoint package whose title and body are editable text runs. */
export async function buildEditableBrochurePptx({
  brochure,
}: {
  brochure: PublicationBrochure;
}): Promise<Buffer> {
  const slides = brochure.slides.slice(0, 2);
  const zip = new JSZip();
  const slideOverrides = slides
    .map(
      (_, index) =>
        `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    )
    .join("");
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  ${slideOverrides}
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`,
  );
  zip.file(
    "docProps/core.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${xml(brochure.title)}</dc:title>
  <dc:subject>${xml(brochure.subtitle)}</dc:subject>
</cp:coreProperties>`,
  );
  const slideIds = slides
    .map(
      (_, index) =>
        `<p:sldId id="${256 + index}" r:id="rId${index + 1}"/>`,
    )
    .join("");
  zip.file(
    "ppt/presentation.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldIdLst>${slideIds}</p:sldIdLst>
  <p:sldSz cx="9144000" cy="6858000" type="screen4x3"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`,
  );
  const rels = slides
    .map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index + 1}.xml"/>`,
    )
    .join("");
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`,
  );
  slides.forEach((slide, index) => {
    zip.file(
      `ppt/slides/slide${index + 1}.xml`,
      slideXml(slide.title, slide.body),
    );
  });
  return zip.generateAsync({ type: "nodebuffer" });
}

/** OpenRouter text model that wrote the brochure. A dedicated publication model overrides it. */
export function publicationDocumentModel() {
  const dedicated = process.env.OPENROUTER_PUBLICATION_MODEL?.trim();
  if (dedicated) return dedicated;
  return readLlmModel();
}
