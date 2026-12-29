// Import data/media only. Never execute scripts from the supplied HTML archive.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/import-nazari-world.mjs <Nazari V18 HTML>");
const html = fs.readFileSync(source, "utf8");
function payload(id) {
  const tag = `<script type="text/plain" id="${id}">`;
  const at = html.indexOf(tag);
  if (at < 0) throw new Error(`Missing archive section: ${id}`);
  const start = at + tag.length;
  const end = html.indexOf("</script>", start);
  if (end < 0) throw new Error(`Unclosed archive section: ${id}`);
  return html.slice(start, end);
}
const world = payload("pf-world");
const split = world.indexOf("\n");
const index = JSON.parse(world.slice(0, split));
const ui = Buffer.from(world.slice(split + 1, split + 1 + index.ui), "base64").toString("utf8");
function jsonConstant(text, name) {
  const line = text.split("\n").find(line => line.startsWith(`const ${name}=`));
  if (!line) throw new Error(`Missing data constant ${name}`);
  return JSON.parse(line.slice(line.indexOf("=") + 1).replace(/;\s*$/, ""));
}
const data = jsonConstant(ui, "D");
let architecture;
function bytes(key) {
  const entry = index.entries[key];
  if (!entry) throw new Error(`Missing media entry ${key}`);
  let uri;
  if (entry.slot) uri = payload(`pf-${entry.slot}`);
  else if (entry.ref) {
    architecture ??= payload("pf-arch");
    const needle = `"${entry.ref}":"data:`;
    const at = architecture.indexOf(needle);
    if (at < 0) throw new Error(`Missing architecture reference ${entry.ref}`);
    const start = at + entry.ref.length + 4;
    uri = architecture.slice(start, start + entry.size);
  } else uri = world.slice(split + 1 + entry.offset, split + 1 + entry.offset + entry.size);
  if (!/^data:(image\/(webp|jpeg|png)|video\/mp4);base64,/.test(uri)) throw new Error(`Unsupported media ${key}`);
  return Buffer.from(uri.slice(uri.indexOf(",") + 1), "base64");
}
const output = path.resolve("assets/nazari");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "nazari-world-"));
const images = [], videos = [], destinations = [];
const guide = ui.slice(ui.indexOf("const guide14={"), ui.indexOf("const granted14="));
for (const match of guide.matchAll(/^\s*(\w+):\['([^']*)','([^']*)','([^']*)',(\d+)\]/gm)) {
  const [, key, title, description, media, episode] = match;
  const id = `world-${key}`, file = `${id}.webp`;
  await sharp(bytes(data.map[media] || media)).resize({ width: 1400, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(output, file));
  const info = await sharp(path.join(output, file)).metadata();
  images.push({ id, file, title, width: info.width, height: info.height });
  destinations.push({ id, title, description, episode: Number(episode) });
}
if (destinations.length !== 15) throw new Error("Expected 15 city destinations");
const clips = [
  { key: "tour", id: "world-tour", title: "گشت در شهر نظری", description: "فیلم شهر نظری از آرشیو متاورس نسخه ۱۸." },
  { key: "season", id: "world-season", title: "تیزر فصل اول — معجون پنج‌حسی", description: "تیزر فصل اول از آرشیو شهر نظری." },
  ...data.clips.slice(0, 5).map((clip, i) => ({ key: `e${i + 1}`, id: `world-episode-${i + 1}`, title: clip.title, description: clip.sum })),
];
for (const clip of clips) {
  const original = bytes(data.map[clip.key]);
  const input = path.join(scratch, `${clip.id}.mp4`);
  fs.writeFileSync(input, original);
  const file = `${clip.id}.mp4`, poster = `${clip.id}-poster.webp`;
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-vf", "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2", "-c:v", "libx264", "-threads", "2", "-preset", "fast", "-crf", "26", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", path.join(output, file)]);
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", "1", "-i", path.join(output, file), "-frames:v", "1", "-c:v", "libwebp", path.join(output, poster)]);
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", path.join(output, file)], { encoding: "utf8" }));
  const video = probe.streams.find(stream => stream.codec_type === "video");
  videos.push({ id: clip.id, title: clip.title, description: clip.description, categories: ["metaverse"], file, poster, width: video.width, height: video.height, duration: Number(probe.format.duration), bytes: fs.statSync(path.join(output, file)).size, originalBytes: original.length });
  console.log(`Imported ${clip.id}`);
}
const social = jsonConstant(html, "SRC");
const calendar = [...social.posts.map(row => ({ ...row, lane: "post" })), ...social.stories.map(row => ({ ...row, lane: "story" }))]
  .filter(row => /^\d{4}-\d{2}-\d{2}$/.test(row.date) && row.title)
  .map((row, i) => ({ id: `reference-${i + 1}`, title: row.title, date: row.date, time: row.time || "", type: row.type || "", lane: row.lane, phase: row.phase || "", goal: row.goal || "", idea: row.idea || "", copy: row.copy || "", cta: row.cta || "" }))
  .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
fs.writeFileSync(path.join(output, "world-media.json"), JSON.stringify({ images, videos }, null, 2) + "\n");
fs.writeFileSync(path.join(output, "world-content.json"), JSON.stringify({ source: path.basename(source), destinations, calendar }, null, 2) + "\n");
console.log(JSON.stringify({ destinations: destinations.length, videos: videos.length, calendar: calendar.length, originalVideoBytes: videos.reduce((n, v) => n + v.originalBytes, 0), optimizedVideoBytes: videos.reduce((n, v) => n + v.bytes, 0) }));
