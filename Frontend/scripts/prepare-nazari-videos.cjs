// Transcode only the owner's supplied clips; retain their original audio.
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const clips = [
  ['wafer-play', 'hf_20261220_151647_670b9d2f-fe77-4295-afad-9d0aec3ecdaf.mp4', 'بازی شخصیت ویفری', ['characters', 'film'], 'شخصیت ویفری در کنار لیوان‌های آب و قاشق؛ مرجع حرکت و بازی شخصیت.'],
  ['pastry-care', 'hf_20261220_151728_c4dd96a8-578a-4958-ab64-a5419d7fe0b6.mp4', 'شیرینی و لحظهٔ آرامش', ['characters', 'experience', 'film'], 'شخصیت شیرینی روی میز کنار فنجان؛ مرجع رفتار، احساس و تجربهٔ محصول.'],
  ['cookie-mirror', 'hf_20261220_151749_f99e2816-2b85-4f5f-b93a-acfe8e28e203.mp4', 'شخصیت شیرینی و آینه', ['characters', 'film'], 'شخصیت شیرینی با آینه و جزئیات رنگی؛ مرجع ژست و بیان احساس.'],
  ['cafe-story', 'hf_20261220_160131_15e891a1-9143-4850-94cc-e51b2c653622.mp4', 'تجربهٔ کافهٔ نظری', ['architecture', 'experience', 'film'], 'کافه، مصالح روشن، حضور انسان و تجربهٔ چشیدن کیک در کنار شخصیت شکلاتی.'],
  ['bakery-story', 'hf_20261220_160240_242215c1-42b5-494c-b9e9-a2f1e0bcf92d.mp4', 'داستان شیرینی‌پزی نظری', ['architecture', 'characters', 'experience', 'film'], 'شیرینی‌پزی، شخصیت شیرینی و تجربهٔ کودک؛ مرجع پیوند فضا، محصول و انسان.'],
];
async function main() {
  const output = path.join(__dirname, '../assets/nazari');
  await fs.mkdir(output, { recursive: true });
  const catalog = [];
  for (const [id, sourceFile, title, categories, description] of clips) {
    const source = path.join('/home/kanoon/Downloads', sourceFile);
    const file = `${id}.mp4`, poster = `${id}-poster.webp`;
    execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', source, '-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'fast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', path.join(output, file)]);
    execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', '0.5', '-i', source, '-frames:v', '1', '-vf', 'scale=360:-2', '-c:v', 'libwebp', '-quality', '80', path.join(output, poster)]);
    const info = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-print_format', 'json', '-show_streams', '-show_format', path.join(output, file)]));
    const video = info.streams.find(s => s.codec_type === 'video');
    catalog.push({ id, title, description, categories, file, poster, width: video.width, height: video.height, duration: Number(info.format.duration), bytes: (await fs.stat(path.join(output, file))).size, originalBytes: (await fs.stat(source)).size });
  }
  await fs.writeFile(path.join(output, 'videos.json'), JSON.stringify(catalog, null, 2) + '\n');
  console.log({ clips: catalog.length, originalBytes: catalog.reduce((s,v) => s+v.originalBytes, 0), bytes: catalog.reduce((s,v) => s+v.bytes, 0) });
}
main().catch(error => { console.error(error); process.exitCode = 1; });
