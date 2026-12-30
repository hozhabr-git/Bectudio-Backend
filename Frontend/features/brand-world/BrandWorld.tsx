"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpLeft, Building2, Users, Brain, Expand } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { brandMediaUrl } from "./catalog";
import { useBrandMedia, type BrandMediaAsset } from "./media-context";
import { useI18n } from "@/lib/i18n/locale-provider";
import { ROUTES } from "@/lib/routes";
import { BrandVideoGallery } from "./BrandVideoGallery";

export function BrandWorldBanner({ brandName }: { brandName: string }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const assets = useBrandMedia();
  const hero = assets.find(item => item.id === "city") ?? assets.find(item => item.kind === "place");
  return <section className="bw-hero">
    <div className="bw-hero-copy">
      <span className="bw-eyebrow">bextudio / {fa ? "جهان برند" : "BRAND WORLD"}</span>
      <h1>{fa ? "از دانش برند، تا جهانی زنده" : "From brand knowledge to a living world"}</h1>
      <p>{brandName} · {fa ? "پاسخ‌ها، شخصیت‌ها و فضاها؛ کنار هم، در یک مغز یکپارچه." : "Answers, characters and places, connected in one brand brain."}</p>
      <div className="bw-actions"><Link className="bw-button" href={ROUTES.brainBrand}><Brain size={17} />{fa ? "ورود به مغز برند" : "Open brand brain"}</Link><Link className="bw-button secondary" href="/services/architecture">{fa ? "معماری و جهان برند" : "Architecture & brand world"}<ArrowUpLeft size={17} /></Link></div>
    </div>
    <div className="bw-hero-image">{hero ? <Image src={brandMediaUrl(hero.id)} alt={hero.title} fill sizes="(max-width: 760px) 100vw, 50vw" unoptimized priority /> : <div className="bw-orbit" aria-hidden><Brain size={100} strokeWidth={1} /><span>bextudio</span></div>}</div>
  </section>;
}

export function BrandWorld({ brandName, initialKind = "place" }: { brandName: string; initialKind?: "place" | "character" }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const [kind, setKind] = useState(initialKind);
  const [selected, setSelected] = useState<BrandMediaAsset | null>(null);
  const assets = useBrandMedia();
  if (!assets.some(item => item.kind === "place" || item.kind === "character")) return <div className="bw-page"><BrandWorldBanner brandName={brandName} /><div className="bw-paper bw-empty">{fa ? "هنوز تصویری برای جهان این برند ثبت نشده است. دارایی‌های هر برند جداگانه نمایش داده می‌شوند." : "No visual assets have been added to this brand yet. Each brand has its own separate library."}</div></div>;
  const media = assets.filter(item => item.kind === kind);
  return <div className="bw-page">
    <BrandWorldBanner brandName={brandName} />
    <div className="bw-section-heading"><div><span className="bw-eyebrow">{brandName} / VISUAL WORLD</span><h2>{fa ? "معماری و شخصیت‌های برند" : "Brand places & characters"}</h2><p>{fa ? "تصاویر مرجع برند؛ برای مشاهدهٔ جزئیات، هر کارت را باز کنید." : "Brand reference images. Open a card to explore the details."}</p></div><span className="bw-count">{media.length} {fa ? "تصویر" : "images"}</span></div>
    <div className="bw-tabs" role="group" aria-label={fa ? "نوع تصاویر" : "Image category"}><button aria-pressed={kind === "place"} onClick={() => setKind("place")}><Building2 size={17} />{fa ? "فضاها و معماری" : "Places & architecture"}</button><button aria-pressed={kind === "character"} onClick={() => setKind("character")}><Users size={17} />{fa ? "شخصیت‌ها" : "Characters"}</button></div>
    <div className={`bw-gallery ${kind === "character" ? "characters" : ""}`}>
      {media.map((item, index) => <button className="bw-media-card" key={item.id} onClick={() => setSelected(item)}>
        <div className="bw-media-image"><Image src={brandMediaUrl(item.id)} alt={item.title} fill sizes="(max-width: 640px) 90vw, (max-width: 1100px) 45vw, 30vw" unoptimized /><span className="bw-image-tag">{brandName}</span></div>
        <div className="bw-media-caption"><div><small>{String(index + 1).padStart(2, "0")} / {kind === "place" ? "ARCHITECTURE" : "CHARACTER"}</small><h3>{item.title}</h3></div><Expand size={18} /></div>
      </button>)}
    </div>
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-5xl"><DialogTitle>{selected?.title}</DialogTitle><DialogDescription>{fa ? "مرجع تصویری برند · bextudio" : "Brand visual reference · bextudio"}</DialogDescription>{selected && <Image src={brandMediaUrl(selected.id)} alt={selected.title} width={selected.width} height={selected.height} unoptimized className="max-h-[75dvh] w-full rounded-xl object-contain" />}</DialogContent></Dialog>
    <BrandVideoGallery key={kind} brandName={brandName} category={kind === "character" ? "characters" : "architecture"} />
  </div>;
}
