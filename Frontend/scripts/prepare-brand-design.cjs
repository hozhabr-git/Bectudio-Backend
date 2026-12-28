// Extract only the supplied reference's brain illustration, without executing HTML.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
async function main() {
  const source = '/home/kanoon/Projects/MHI-Platform/MHI_AI_Native_Brand_V35_City_Brain_Access_FA.html';
  let buffer = '', capturing = false;
  for await (const chunk of fs.createReadStream(source, { encoding: 'utf8' })) {
    buffer += chunk;
    if (!capturing) {
      const match = /"brain"\s*:\s*"data:image\/webp;base64,/.exec(buffer);
      if (!match) { buffer = buffer.slice(-100); continue; }
      buffer = buffer.slice(match.index + match[0].length);
      capturing = true;
    }
    const end = buffer.indexOf('"');
    if (end < 0) continue;
    const directory = path.join(__dirname, '../public/brand-design');
    fs.mkdirSync(directory, { recursive: true });
    await sharp(Buffer.from(buffer.slice(0, end), 'base64')).resize({ width: 900, withoutEnlargement: true }).webp({ quality: 85 }).toFile(path.join(directory, 'brain.webp'));
    console.log('Extracted reference brain illustration');
    return;
  }
  throw new Error('Brain illustration was not found');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
