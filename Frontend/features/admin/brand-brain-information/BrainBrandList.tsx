"use client";
import Link from "next/link";
import { BrainIcon, ArrowUpLeftIcon, SearchIcon, LibraryIcon } from "lucide-react";
import { DSCard } from "@/components/ds/Card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/locale-provider";
import type { PaginationState } from "@/lib/pagination";
import type { BrainBrand } from "./types";
const root = "/admin/brand-brain-information";
export function BrainBrandList({ brands, pagination, search }: { brands: BrainBrand[]; pagination: PaginationState; search: string }) {
  const { locale, dir, t } = useI18n();
  const fa = locale === "fa";
  const href = (page: number) => `${root}?${new URLSearchParams({ q: search, page: String(page) })}`;
  return <main dir={dir} className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-10">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2"><h1 className="text-3xl font-semibold">{t("admin.brandBrainInformation")}</h1>
        <p className="max-w-2xl text-sm leading-7 text-muted-foreground">{fa ? "برند را انتخاب کنید تا سؤال‌ها، پاسخ‌های صاحب برند و پیوست‌های مغز آن را مشاهده و مدیریت کنید." : "Choose a brand to view and manage its questions, owner answers, and Brain attachments."}</p></div>
      <Button variant="outline" asChild><Link href={`${root}/question-bank`}><LibraryIcon className="size-4" />{fa ? "بانک مشترک سؤالات" : "Shared question bank"}</Link></Button>
    </header>
    <form action={root} className="flex gap-2" role="search">
      <Input key={search} name="q" defaultValue={search} maxLength={100} aria-label={fa ? "جست‌وجوی برند" : "Search brands"} placeholder={fa ? "جست‌وجوی برند…" : "Search brands…"} className="min-h-11 rounded-xl" />
      <Button type="submit" className="min-h-11 rounded-xl"><SearchIcon className="size-4" />{fa ? "جست‌وجو" : "Search"}</Button>
    </form>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {brands.map(brand => <Link key={brand.id} href={`${root}/${brand.id}`} data-brain-brand={brand.id} className="rounded-[20px] focus-visible:outline-2 focus-visible:outline-primary">
        <DSCard hover className="h-full space-y-5 p-5"><div className="flex items-center justify-between"><span className="rounded-xl bg-primary/10 p-3 text-primary"><BrainIcon className="size-6" /></span><ArrowUpLeftIcon className="size-5 text-muted-foreground" /></div>
          <div className="space-y-1"><h2 dir="auto" className="break-words text-xl font-semibold">{brand.name}</h2><p className="min-h-5 text-sm text-muted-foreground" dir="auto">{brand.industry}</p></div>
          <p className="text-sm text-primary">{fa ? "سؤال‌ها، پاسخ‌ها و پیوست‌ها" : "Questions, answers & attachments"}</p>
        </DSCard></Link>)}
    </div>
    {!brands.length && <DSCard className="p-8 text-center text-muted-foreground">{fa ? "برندی پیدا نشد." : "No brands found."}</DSCard>}
    <nav aria-label={fa ? "صفحه‌بندی برندها" : "Brand pagination"} className="flex items-center justify-between gap-3">
      {pagination.hasPreviousPage ? <Button variant="outline" asChild><Link href={href(pagination.page - 1)}>{fa ? "قبلی" : "Previous"}</Link></Button> : <span />}
      <span className="text-sm text-muted-foreground">{fa ? "صفحه" : "Page"} {pagination.page}</span>
      {pagination.hasNextPage ? <Button variant="outline" asChild><Link href={href(pagination.page + 1)}>{fa ? "بعدی" : "Next"}</Link></Button> : <span />}
    </nav>
  </main>;
}
