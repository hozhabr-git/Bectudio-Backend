"use client";

import Image from "next/image";
import Link from "next/link";
import { Building2, Globe2, Layers, NotebookPen, Users, Sparkles, Film, ImageIcon, Megaphone, ArrowUpLeft } from "lucide-react";
import type { AgentCatalogWorkspace } from "@/features/agents/catalog/types";
import { isCustomerAgentVisible } from "@/features/agents/catalog/visibility";
import { localizeAgentName } from "@/features/agents/catalog/agent-copy";
import type { IntakePageData } from "@/features/questionnaire/types";
import { useI18n } from "@/lib/i18n/locale-provider";
import { agentPath, studioPath, ROUTES } from "@/lib/routes";
import { BrandVideoGallery } from "./BrandVideoGallery";

export function BrandBrainHub({ workspace, data }: { workspace: AgentCatalogWorkspace; data: IntakePageData | null }) {
  const { locale } = useI18n();
  const fa = locale === "fa";
  const brandName = workspace.access.brandName;
  const total = data?.completion.totalQuestions ?? 0;
  const answered = data?.completion.answeredQuestions ?? 0;
  const creation = workspace.agents.filter(a => isCustomerAgentVisible(a.key, a.name, a.slug)).map(a => ({
    title: localizeAgentName(a.key, a.name, locale), href: agentPath(a.slug), Icon: a.key === "VIDEO_GENERATOR" ? Film : a.key === "IMAGE_GENERATOR" ? ImageIcon : Megaphone,
  }));
  const studios = (workspace.vipSkills ?? []).filter(a => isCustomerAgentVisible(a.key, a.name, a.slug)).map(a => ({ title: a.name, href: a.studio ? studioPath(a.slug) : agentPath(a.slug), Icon: Sparkles }));
  const worlds = [
    { title: fa ? "معماری و فضا" : "Architecture", href: "/services/architecture", Icon: Building2 },
    { title: fa ? "شخصیت‌های برند" : "Characters", href: "/services/architecture?view=characters", Icon: Users },
    { title: fa ? "سوشال و شبکه‌های اجتماعی" : "Social networks", href: "/services/social-networks", Icon: Globe2 },
    { title: fa ? "جهان و متاورس" : "World & metaverse", href: "/services/metaverse", Icon: Layers },
  ];
  return <div className="bw-page bw-hub-page">
    <header className="bw-hub-heading"><span className="bw-eyebrow">bextudio / AI NATIVE BRAND</span><h1>{fa ? `یک مغز، یک جهان برای ${brandName}` : `One brain. One world for ${brandName}.`}</h1><p>{fa ? "از شناخت برند تا طراحی، تجربه و اجرا؛ همهٔ مسیرها از یک مغز آغاز می‌شوند." : "From brand understanding to design, experience and execution — connected to one brain."}</p></header>
    <div className="bw-neural-stage">
      <svg className="bw-neural-wires" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true"><g>{[90, 220, 350, 480].map(y => <path key={`l${y}`} d={`M500 280 C300 280 350 ${y} 140 ${y}`} />)}{[90, 220, 350, 480].map(y => <path key={`r${y}`} d={`M500 280 C700 280 650 ${y} 860 ${y}`} />)}<path d="M500 280 C500 400 500 450 500 570" /></g></svg>
      <div className="bw-neural-family bw-neural-left"><h2>{fa ? "خلق و اجرا" : "Create & produce"}</h2>{[...creation, ...studios].slice(0, 4).map(({ title, href, Icon }) => <Link className="bw-neural-node" href={href} key={href}><span><Icon size={28} strokeWidth={1.3} /></span><b>{title}</b></Link>)}</div>
      <Link href={ROUTES.brainBrand} className="bw-neural-brain" aria-label={fa ? "ورود به مغز مرکزی برند" : "Open central brand brain"}><Image src="/brand-design/brain.webp" alt="" width={900} height={860} priority /><span><b>{total || "—"} {fa ? "خانهٔ دانش" : "knowledge cells"}</b>{fa ? "ورود به مغز مرکزی" : "Enter the brand brain"}<small>{answered} / {total} {fa ? "پاسخ ثبت‌شده" : "saved answers"}</small></span></Link>
      <div className="bw-neural-family bw-neural-right"><h2>{fa ? "جهان و تجربه" : "World & experience"}</h2>{worlds.map(({ title, href, Icon }) => <Link className="bw-neural-node" href={href} key={href}><span><Icon size={28} strokeWidth={1.3} /></span><b>{title}</b></Link>)}</div>
      <div className="bw-neural-bottom"><Link href={ROUTES.brainRoadmap}><Layers size={23} />{fa ? "ساخت برند" : "Build the brand"}</Link><Link href={`${ROUTES.brainBrand}#notes`}><NotebookPen size={23} />{fa ? "ملاحظات صاحب برند" : "Owner considerations"}</Link><Link href={`${ROUTES.brainBrand}#chat`}><Sparkles size={23} />{fa ? "گفتگو با مغز" : "Talk to the brain"}</Link></div>
    </div>
    {[...creation, ...studios].length > 4 && <div className="bw-hub-more">{[...creation, ...studios].slice(4).map(({ title, href }) => <Link className="bw-button secondary" href={href} key={href}>{title}<ArrowUpLeft size={16} /></Link>)}</div>}
    <BrandVideoGallery brandName={brandName} category="experience" />
  </div>;
}
