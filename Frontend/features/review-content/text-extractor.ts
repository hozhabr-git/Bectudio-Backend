import "server-only";

// Shared document extraction for review rendering and cached markdown.
import JSZip from "jszip";

import { DomainError } from "@/lib/errors";

const docxMimeTypes = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const pdfMimeTypes = new Set(["application/pdf"]);

const textMimeTypes = new Set([
  "text/plain",
  "text/markdown",
  "text/csv",
]);

function stripXmlTags(xml: string): string {
  return xml
    .replace(/<w:p[^>]*\/>/g, "\n")
    .replace(/<w:p[^>]*>/g, "\n")
    .replace(/<\/w:p>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractFromDocx(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const docXml = zip.file("word/document.xml");
  if (!docXml) {
    throw new DomainError("text_extractor", "DOCX file has no document.xml.");
  }
  const xml = await docXml.async("string");
  return stripXmlTags(xml);
}

type ExtractionLimits = { maxPages?: number; maxTextLength?: number; timeoutMs?: number };

async function extractFromPdf(buffer: Buffer, limits?: ExtractionLimits): Promise<string> {
  // Loaded lazily: pdf-parse pulls in pdfjs-dist (which needs a very recent
  // Node and uses Promise.withResolvers). A top-level import made every module
  // that transitively imports this file crash at load on the deploy runtime —
  // including pages that never extract a PDF. Importing it only here keeps PDF
  // parsing isolated to the one path that actually needs it.
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const extract = async () => {
      if (limits?.maxPages) {
        const info = await parser.getInfo();
        if (info.total > limits.maxPages) throw new DomainError("text_extractor", "PDF page limit exceeded.");
      }
      const result = await parser.getText();
      if (limits?.maxTextLength && result.text.length > limits.maxTextLength) throw new DomainError("text_extractor", "PDF text limit exceeded.");
      return result.text.trim();
    };
    if (!limits?.timeoutMs) return await extract();
    return await Promise.race([extract(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => { reject(new DomainError("text_extractor", "PDF extraction timed out.")); void parser.destroy().catch(() => undefined); }, limits.timeoutMs);
    })]);
  } finally {
    if (timer) clearTimeout(timer);
    await parser.destroy();
  }
}

function extractFromText(buffer: Buffer): string {
  return buffer.toString("utf-8").trim();
}

export async function extractTextFromFile(
  buffer: Buffer,
  mimeType: string | null,
  limits?: ExtractionLimits,
): Promise<string> {
  const mime = mimeType ?? "";

  if (docxMimeTypes.has(mime)) {
    return extractFromDocx(buffer);
  }

  if (pdfMimeTypes.has(mime)) {
    return extractFromPdf(buffer, limits);
  }

  if (textMimeTypes.has(mime)) {
    return extractFromText(buffer);
  }

  throw new DomainError(
    "text_extractor",
    `Unsupported file type for text extraction: ${mime || "unknown"}`,
  );
}
