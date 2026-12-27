"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readZipEntries = readZipEntries;
const node_zlib_1 = require("node:zlib");
const LOCAL_SIG = 0x04034b50;
const CENTRAL_SIG = 0x02014b50;
const EOCD_SIG = 0x06054b50;
const MAX_ENTRIES = 200;
const MAX_UNCOMPRESSED = 32 * 1024 * 1024;
function findEocd(buffer) {
    const min = Math.max(0, buffer.length - 22 - 65535);
    for (let offset = buffer.length - 22; offset >= min; offset -= 1) {
        if (buffer.readUInt32LE(offset) === EOCD_SIG)
            return offset;
    }
    return -1;
}
function decodeZipName(bytes, flags) {
    const utf8 = bytes.toString('utf8');
    if (flags & 0x800)
        return utf8;
    if (!utf8.includes('\uFFFD') && (/^[\x20-\x7E]+$/.test(utf8) || /[\u0600-\u06FF]/.test(utf8)))
        return utf8;
    try {
        return new TextDecoder('windows-1256').decode(bytes);
    }
    catch {
        return utf8;
    }
}
function safePath(path) {
    const normalized = path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.endsWith('/'))
        return null;
    if (normalized.split('/').some((part) => part === '..' || part === ''))
        return null;
    if (normalized.startsWith('__MACOSX/') || normalized.endsWith('/.DS_Store') || normalized === '.DS_Store')
        return null;
    return normalized;
}
function readZipEntries(buffer) {
    const eocd = findEocd(buffer);
    if (eocd < 0)
        throw new Error('The zip file could not be read.');
    const count = buffer.readUInt16LE(eocd + 10);
    let offset = buffer.readUInt32LE(eocd + 16);
    if (count > MAX_ENTRIES)
        throw new Error('The zip file has too many files.');
    const entries = [];
    let total = 0;
    for (let index = 0; index < count; index += 1) {
        if (buffer.readUInt32LE(offset) !== CENTRAL_SIG)
            throw new Error('The zip file could not be read.');
        const method = buffer.readUInt16LE(offset + 10);
        const compressedSize = buffer.readUInt32LE(offset + 20);
        const uncompressedSize = buffer.readUInt32LE(offset + 24);
        const nameLength = buffer.readUInt16LE(offset + 28);
        const extraLength = buffer.readUInt16LE(offset + 30);
        const commentLength = buffer.readUInt16LE(offset + 32);
        const localOffset = buffer.readUInt32LE(offset + 42);
        const flags = buffer.readUInt16LE(offset + 8);
        const rawName = decodeZipName(buffer.subarray(offset + 46, offset + 46 + nameLength), flags);
        offset += 46 + nameLength + extraLength + commentLength;
        const path = safePath(rawName);
        if (!path)
            continue;
        if (buffer.readUInt32LE(localOffset) !== LOCAL_SIG)
            throw new Error('The zip file could not be read.');
        const localNameLength = buffer.readUInt16LE(localOffset + 26);
        const localExtraLength = buffer.readUInt16LE(localOffset + 28);
        const dataStart = localOffset + 30 + localNameLength + localExtraLength;
        const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
        let content;
        if (method === 0)
            content = Buffer.from(compressed);
        else if (method === 8)
            content = (0, node_zlib_1.inflateRawSync)(compressed);
        else
            throw new Error(`The zip file uses an unsupported compression method for ${path}.`);
        if (uncompressedSize && content.length !== uncompressedSize)
            throw new Error(`The zip entry ${path} is damaged.`);
        total += content.length;
        if (total > MAX_UNCOMPRESSED)
            throw new Error('The unzipped files must be 32 MB or smaller.');
        entries.push({ path, content });
    }
    return entries;
}
//# sourceMappingURL=zip-entries.js.map