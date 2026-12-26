export type LogoTheme = {
  src: string;
  ink: string;
  accent: string;
  paper: string;
  user?: string;
};

function seedOf(text: string) {
  let hash = 2166136261;
  for (const char of text) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function unit(seed: number, step: number) {
  let value = (seed + step * 997) >>> 0;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  return (value >>> 0) / 4294967296;
}

export function contentMotif(text: string) {
  const plain = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "slide";
  const words = plain.split(" ").filter(Boolean).slice(0, 8);
  const marks = words.length > 0 ? words : ["slide"];
  const seed = seedOf(plain);
  const kind = Math.floor(unit(seed, 1) * 3);
  const content =
    kind === 0
      ? marks
          .map((word, index) => {
            const x = Math.round(36 + (index * 728) / Math.max(1, marks.length));
            const y = Math.round(48 + (word.length % 6) * 14 + unit(seed, index + 3) * 28);
            return `${index === 0 ? "M" : "L"}${x} ${y}`;
          })
          .join(" ")
      : kind === 1
        ? marks
            .map((word, index) => {
              const x = Math.round(48 + index * (700 / Math.max(1, marks.length)));
              const y = Math.round(150 - Math.min(110, word.length * 12));
              return `M${x} 156 L${x} ${y}`;
            })
            .join(" ")
        : `M40 ${Math.round(70 + unit(seed, 4) * 40)} C ${Math.round(160 + unit(seed, 5) * 80)} 20, ${Math.round(360 + unit(seed, 6) * 80)} 160, 760 ${Math.round(50 + unit(seed, 7) * 50)}`;
  const sweep = `M28 132 C ${Math.round(140 + unit(seed, 8) * 60)} 40, ${Math.round(420 + unit(seed, 9) * 70)} 168, 772 96`;
  const dots = marks
    .slice(0, 5)
    .map((word, index) => {
      const cx = Math.round(80 + index * 140 + unit(seed, index + 11) * 24);
      const cy = Math.round(36 + (word.length % 4) * 16);
      return `<circle class="draw accent" cx="${cx}" cy="${cy}" r="${6 + (word.length % 3)}" />`;
    })
    .join("");
  return `<svg class="motif" viewBox="0 0 800 180" aria-hidden="true"><path class="draw" d="${content}" /><path class="draw user" d="${sweep}" />${dots}</svg>`;
}

const MOTION_STYLE = `.motif{position:absolute;left:8vw;right:8vw;bottom:6vh;width:84vw;height:22vh;overflow:visible;}.motif .draw{fill:none;stroke:var(--logo-ink,#1a1a1a);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:900;stroke-dashoffset:900;}.motif .draw.user{stroke:var(--user-color,var(--logo-accent,#1a1a1a));}.motif .draw.accent{stroke:var(--logo-accent,#1a1a1a);}.slide.is-active .motif .draw{animation:draw 1.2s ease forwards;}.slide.is-active .motif .draw.user{animation-delay:.18s;}.slide.is-active .motif .draw.accent{animation-delay:.36s;}@keyframes draw{to{stroke-dashoffset:0;}}`;

export function withContentMotion(html: string, userColor?: string) {
  if (!html.trim()) return html;
  const color = userColor && /^#[0-9a-fA-F]{6}$/.test(userColor) ? userColor : "#0A0A2E";
  let next = html.replace(/<style id="slide-motion">[\s\S]*?<\/style>/gi, "");
  const style = `<style id="slide-motion">:root{--user-color:${color};}${MOTION_STYLE}</style>`;
  next = next.includes("</head>") ? next.replace("</head>", `${style}</head>`) : `${style}${next}`;
  next = next.replace(
    /<(section|div|article)\b([^>]*\bclass="[^"]*\bslide\b[^"]*"[^>]*)>([\s\S]*?)<\/\1>/gi,
    (slide, tag: string, attrs: string, body: string) => {
      if (body.includes('class="motif"')) return slide;
      const text = body.replace(/<svg[\s\S]*?<\/svg>/gi, " ").replace(/<[^>]+>/g, " ");
      return `<${tag}${attrs}>${body}${contentMotif(text)}</${tag}>`;
    },
  );
  return next;
}

const FALLBACK_THEME = {
  ink: "#1a1a1a",
  accent: "#1a1a1a",
  paper: "#f7f4ee",
};

export function themePresentationHtml(html: string, theme: LogoTheme) {
  if (!html.trim() || !theme.src.trim()) return html;
  const user = theme.user && /^#[0-9a-fA-F]{6}$/.test(theme.user) ? theme.user : theme.accent;
  const styled = withContentMotion(html, user);
  const style = `<style id="logo-theme">:root{--logo-ink:${theme.ink};--logo-accent:${theme.accent};--logo-paper:${theme.paper};--user-color:${user};}.brand-logo{position:absolute;top:1.1rem;inset-inline-end:1.25rem;height:2.4rem;width:auto;max-width:9rem;object-fit:contain;z-index:5;pointer-events:none;}.slide,section{position:relative;}.draw.user{stroke:var(--user-color)!important;}.draw.accent{stroke:var(--logo-accent)!important;}.draw{stroke:var(--logo-ink)!important;}.nav button,[data-next],[data-prev]{background:var(--logo-ink)!important;}</style>`;
  let next = styled.replace(/<style id="logo-theme">[\s\S]*?<\/style>/gi, "");
  next = next.replace(/<img class="brand-logo"[^>]*>/gi, "");
  next = next.includes("</head>") ? next.replace("</head>", `${style}</head>`) : `${style}${next}`;
  const logo = `<img class="brand-logo" alt="" src="${theme.src.replaceAll('"', "&quot;")}" />`;
  const slideTag =
    /<(section|div|article)\b([^>]*\bclass="[^"]*\bslide\b[^"]*"[^>]*)>/gi;
  if (slideTag.test(next)) {
    slideTag.lastIndex = 0;
    next = next.replace(slideTag, `<$1$2>${logo}`);
  } else if (/<section\b/i.test(next)) {
    next = next.replace(/<section\b([^>]*)>/gi, `<section$1>${logo}`);
  } else if (/<body\b[^>]*>/i.test(next)) {
    next = next.replace(/<body\b([^>]*)>/i, `<body$1>${logo}`);
  } else {
    next = `${logo}${next}`;
  }
  return next;
}

function hex(channel: number) {
  return Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0");
}

function color(r: number, g: number, b: number) {
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export async function logoThemeFromSrc(src: string): Promise<LogoTheme | null> {
  if (!src.trim() || typeof document === "undefined") return null;
  const img = new Image();
  img.decoding = "async";
  if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
  const loaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
  if (!loaded) return null;
  const width = 160;
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * (width / Math.max(1, img.naturalWidth || 1))));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { src, ...FALLBACK_THEME };
  ctx.drawImage(img, 0, 0, width, height);
  const compact = document.createElement("canvas");
  compact.width = 24;
  compact.height = 24;
  const sample = compact.getContext("2d", { willReadFrequently: true });
  sample?.drawImage(canvas, 0, 0, 24, 24);
  const pixels = sample?.getImageData(0, 0, 24, 24).data;
  const buckets = new Map<string, { r: number; g: number; b: number; n: number; sat: number; lum: number }>();
  if (pixels) {
    for (let index = 0; index < pixels.length; index += 4) {
      const alpha = pixels[index + 3] ?? 0;
      if (alpha < 140) continue;
      const r = pixels[index] ?? 0;
      const g = pixels[index + 1] ?? 0;
      const b = pixels[index + 2] ?? 0;
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (lum > 0.94) continue;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, n: 0, sat: 0, lum: 0 };
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.n += 1;
      bucket.sat += sat;
      bucket.lum += lum;
      buckets.set(key, bucket);
    }
  }
  const colors = [...buckets.values()].map((bucket) => ({
    r: bucket.r / bucket.n,
    g: bucket.g / bucket.n,
    b: bucket.b / bucket.n,
    sat: bucket.sat / bucket.n,
    lum: bucket.lum / bucket.n,
  }));
  const ink = [...colors].sort((left, right) => left.lum - right.lum)[0];
  const accent = [...colors].sort((left, right) => right.sat - left.sat || left.lum - right.lum)[0];
  const chosenInk = ink ? color(ink.r, ink.g, ink.b) : FALLBACK_THEME.ink;
  const chosenAccent = accent ? color(accent.r, accent.g, accent.b) : chosenInk;
  const paper = accent
    ? color(accent.r + (255 - accent.r) * 0.9, accent.g + (255 - accent.g) * 0.9, accent.b + (255 - accent.b) * 0.9)
    : FALLBACK_THEME.paper;
  let embedded = src;
  try {
    embedded = canvas.toDataURL("image/png");
  } catch {
    embedded = src;
  }
  return { src: embedded, ink: chosenInk, accent: chosenAccent, paper };
}

export function bytesToDataUrl(bytes: Uint8Array, mediaType: string) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return `data:${mediaType || "image/png"};base64,${btoa(binary)}`;
}

export async function readLogoSrc(src: string) {
  if (src.startsWith("data:")) return src;
  const response = await fetch(src);
  if (!response.ok) return "";
  const type = response.headers.get("content-type") || "image/png";
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${type};base64,${btoa(binary)}`;
}
