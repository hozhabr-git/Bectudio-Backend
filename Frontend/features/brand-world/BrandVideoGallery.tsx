"use client";

import { Film } from "lucide-react";
import { useI18n } from "@/lib/i18n/locale-provider";
import { brandMediaUrl } from "./catalog";
import { useBrandMedia } from "./media-context";

export function BrandVideoGallery({ brandName, category = "film" }: { brandName: string; category?: string }) {
  const { locale } = useI18n();
  const clips = useBrandMedia().filter(clip => clip.mimeType.startsWith("video/") && clip.categories.includes(category));
  if (!clips.length) return null;
  return <section className="bw-video-library" aria-label={locale === "fa" ? "ویدیوهای مرجع برند" : "Brand reference videos"}>
    <div className="bw-section-heading"><div><span className="bw-eyebrow">{brandName} / IN MOTION</span><h2>{locale === "fa" ? "جهان برند در حرکت" : "The brand world in motion"}</h2><p>{locale === "fa" ? "ویدیوهای مرجع ارسالی؛ برای پخش روی هر ویدیو بزنید." : "Your supplied reference films. Select a video to play."}</p></div><span className="bw-count"><Film size={15} />{clips.length}</span></div>
    <div className="bw-video-grid">{clips.map(clip => <article className="bw-video-card" key={clip.id}>
      <video controls playsInline preload="none" poster={clip.posterId ? brandMediaUrl(clip.posterId) : undefined} aria-label={clip.title} width={clip.width} height={clip.height} onPlay={event => {
        // Only one reference should play at a time, including on mobile.
        const current = event.currentTarget;
        current.closest(".bextudio-city-shell")?.querySelectorAll("video").forEach(video => { if (video !== current) video.pause(); });
      }}>
        <source src={brandMediaUrl(clip.id)} type={clip.mimeType} />
        {locale === "fa" ? "مرورگر شما امکان پخش این ویدیو را ندارد." : "Your browser cannot play this video."}
      </video>
      <div><small>{Math.round(clip.duration)}s · {clip.width} × {clip.height}</small><h3>{clip.title}</h3><p>{clip.description}</p></div>
    </article>)}</div>
  </section>;
}
