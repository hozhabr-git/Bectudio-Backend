// Optimize the owner's supplied originals; never modify the source files.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const root = '/media/kanoon/0068-29DF/@Nazari';
const output = path.join(__dirname, '../assets/nazari');
const locations = [
  ['city', 'Nazari City.png', 'شهر نظری'],
  ['park', 'Nazari Amusement Park.png', 'شهربازی نظری'],
  ['park-3', 'Nazari Amusement Park-3.png', 'شهربازی · نمای دوم'],
  ['cafe', 'Nazari Cafe.png', 'کافه نظری'],
  ['cafe-b', 'Nazari Cafe-b.png', 'کافه · نمای دوم'],
  ['cafe-c', 'Nazari Cafe-C.png', 'کافه · نمای سوم'],
  ['theatre', 'Nazari City Theatre-2.png', 'تئاتر شهر نظری'],
  ['academy', 'Nazari Culinary Academy.png', 'آکادمی آشپزی نظری'],
];
(async () => {
  await fs.mkdir(output, { recursive: true });
  const entries = locations.map(([id, file, title]) => ({ id, title, kind: 'place', source: path.join(root, 'City/Diffrent Location', file) }));
  let index = 0;
  for (const dir of (await fs.readdir(path.join(root, 'Character'))).sort()) {
    const folder = path.join(root, 'Character', dir);
    if (!(await fs.stat(folder)).isDirectory()) continue;
    for (const file of (await fs.readdir(folder)).sort()) {
      if (!/\.(png|jpe?g)$/i.test(file)) continue;
      entries.push({ id: `character-${++index}`, title: dir, variant: file.replace(/\.[^.]+$/, ''), kind: 'character', source: path.join(folder, file) });
    }
  }
  const result = [];
  for (const entry of entries) {
    const file = `${entry.id}.webp`;
    const target = path.join(output, file);
    const info = await sharp(entry.source).rotate().resize({ width: entry.kind === 'place' ? 1600 : 960, height: entry.kind === 'place' ? 1200 : 1200, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78, effort: 5 }).toFile(target);
    result.push({ id: entry.id, title: entry.title, variant: entry.variant, kind: entry.kind, file, width: info.width, height: info.height, bytes: info.size, originalBytes: (await fs.stat(entry.source)).size });
  }
  await fs.writeFile(path.join(output, 'catalog.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ files: result.length, originalBytes: result.reduce((s,x)=>s+x.originalBytes,0), optimizedBytes: result.reduce((s,x)=>s+x.bytes,0) }));
})().catch(error => { console.error(error); process.exitCode = 1; });
