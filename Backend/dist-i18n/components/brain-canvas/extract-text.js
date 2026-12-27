"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractReadableText = extractReadableText;
const node_zlib_1 = require("node:zlib");
const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
function findEocd(buffer) {
    const min = Math.max(0, buffer.length - 22 - 65535);
    for (let offset = buffer.length - 22; offset >= min; offset -= 1) {
        if (buffer.readUInt32LE(offset) === EOCD_SIG)
            return offset;
    }
    return -1;
}
function decodeXml(value) {
    return value
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
        .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}
function docxXmlText(xml) {
    return decodeXml(xml
        .replace(/<w:tab\b[^/]*\/>/g, '\t')
        .replace(/<w:br\b[^/]*\/>/g, '\n')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, ''))
        .replace(/\u0000/g, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
function readZipFile(buffer, wanted) {
    const eocd = findEocd(buffer);
    if (eocd < 0)
        return null;
    const count = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);
    for (let index = 0; index < count; index += 1) {
        if (buffer.readUInt32LE(offset) !== CENTRAL_SIG)
            return null;
        const method = buffer.readUInt16LE(offset + 10);
        const compressedSize = buffer.readUInt32LE(offset + 20);
        const uncompressedSize = buffer.readUInt32LE(offset + 24);
        const nameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        const localOffset = buffer.readUInt32LE(offset + 42);
        const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
        offset += 46 + nameLength + extraLength + commentLength;
        if (name !== wanted)
            continue;
        if (buffer.readUInt32LE(localOffset) !== LOCAL_SIG)
            return null;
        const localNameLength = buffer.readUInt16LE(localOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localOffset + 28);
        const dataStart = localOffset + 30 + localNameLength + localExtraLength;
        const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
        const content = method === 0 ? Buffer.from(compressed) : method === 8 ? (0, node_zlib_1.inflateRawSync)(compressed) : null;
        if (!content)
            return null;
        if (uncompressedSize && content.length !== uncompressedSize)
            return null;
        return content;
    }
    return null;
}
function extractReadableText(fileName, mimeType, content) {
    const mime = mimeType.toLowerCase();
    if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml' || /\.(txt|md|markdown|csv|json|xml|html)$/i.test(fileName)) {
        const text = content.toString('utf8').replace(/\u0000/g, '').trim();
        return text.length ? text.slice(0, 6000) : null;
    }
    if (/\.docx$/i.test(fileName) || mime.includes('wordprocessingml')) {
        try {
            const xml = readZipFile(content, 'word/document.xml');
            if (!xml)
                return null;
            const text = docxXmlText(xml.toString('utf8'));
            return text.length ? text.slice(0, 6000) : null;
        }
        catch {
            return null;
        }
    }
    return null;
}
//# sourceMappingURL=extract-text.js.map