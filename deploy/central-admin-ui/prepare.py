"""Port the local admin presentation onto a snapshot of the central application.

Usage: python3 deploy/central-admin-ui/prepare.py /path/to/central-source-snapshot
Only files listed in central-admin-ui-manifest.json should be deployed.
"""

import json
from pathlib import Path
import re
import shutil
import sys

SOURCE = Path(__file__).resolve().parents[2] / "Frontend"
TARGET = Path(sys.argv[1]).resolve()
FILES = []


def write(name, content):
    target = TARGET / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(content)
    FILES.append(name)


def copy(name):
    target = TARGET / name
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(SOURCE / name, target)
    FILES.append(name)


for path in sorted((SOURCE / "lib/i18n").glob("*")):
    if path.is_file():
        copy(str(path.relative_to(SOURCE)))
copy("components/app/LanguageSwitcher.tsx")
copy("features/admin/skill-lines/components/SkillLineBoard.tsx")
copy("features/agents/catalog/agent-copy.ts")

back_bar = (SOURCE / "components/app/AdminBackBar.tsx").read_text()
back_bar = back_bar.replace('import { Button } from "@/components/ui/button";',
    'import { Button } from "@/components/ui/button";\nimport { useI18n } from "@/lib/i18n/locale-provider";')
back_bar = back_bar.replace('  const pathname = usePathname();',
    '  const pathname = usePathname();\n  const { locale, dir } = useI18n();')
back_bar = back_bar.replace('const label = isDeep ? "Back" : "Back to Admin";',
    'const label = locale === "fa" ? (isDeep ? "بازگشت" : "بازگشت به مدیریت") : (isDeep ? "Back" : "Back to Admin");')
back_bar = back_bar.replace('flex w-full max-w-6xl items-center justify-between px-6 py-3',
    'flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-6 py-3 ps-14 md:ps-6')
back_bar = back_bar.replace('<ChevronLeftIcon className="size-4" />',
    '<ChevronLeftIcon className={dir === "rtl" ? "size-4 rotate-180" : "size-4"} />')
back_bar = back_bar.replace('className="flex items-center gap-2"',
    'className="flex flex-wrap items-center gap-2"')
write("components/app/AdminBackBar.tsx", back_bar)

# These helpers are used only by the newly ported admin UI in the legacy app.
locale_source = (TARGET / "lib/i18n/get-locale.ts").read_text()
locale_source = locale_source.replace('  LOCALE_COOKIE,\n', '').replace('  parseLocale,\n', '')
locale_source = locale_source.replace('return parseLocale(jar.get(LOCALE_COOKIE)?.value);',
                                      'return parseAdminLocale(jar.get(ADMIN_LOCALE_COOKIE)?.value);')
(TARGET / "lib/i18n/get-locale.ts").write_text(locale_source)

# Keep the central Supabase logout action; do not bring in Nest auth/cookies.
write("features/auth/components/SignOutForm.tsx", '''"use client";

import type { ReactNode } from "react";
import { logout } from "@/features/auth/actions";

export function SignOutForm({ children, className }: { children: ReactNode; className?: string }) {
  return <form action={logout} className={className}>{children}</form>;
}
''')

sidebar = (SOURCE / "components/app/AdminSidebar.tsx").read_text()
# Canvas upload and owner-command history have no central backend yet. Keep
# navigation limited to working central tools instead of exposing broken links.
sidebar = '\n'.join(line for line in sidebar.split('\n')
                    if 'href: "/admin/brain-canvas"' not in line
                    and 'href: "/admin/brand-owner-note"' not in line)
for icon in ["CpuIcon", "FileTextIcon", "KeyRoundIcon", "MailOpenIcon", "NotebookPenIcon"]:
    sidebar = sidebar.replace(f"  {icon},\n", "")
sidebar = sidebar.replace('href={item.href}\n', 'href={item.href}\n                prefetch={false}\n')
sidebar = sidebar.replace('flex w-64 shrink-0 flex-col', 'flex h-svh w-64 shrink-0 flex-col')
write("components/app/AdminSidebar.tsx", sidebar)

layout = (SOURCE / "app/(admin)/admin/layout.tsx").read_text()
layout = layout.replace('import { AdminSidebar } from "@/components/app/AdminSidebar";',
                        'import { AdminNavigation } from "@/components/app/AdminNavigation";\nimport { adminFonts } from "@/components/app/admin-fonts";\nimport "./admin-ui.css";')
layout = layout.replace('import { AuthOutlet } from "@/components/auth/AuthOutlet";\n', '')
layout = layout.replace('<div dir={localeDir(adminLocale)} lang={adminLocale}>',
                        '<div className={`admin-panel ${adminFonts}`} dir={localeDir(adminLocale)} lang={adminLocale}>')
layout = layout.replace('        <AuthOutlet nextPath="/admin">\n', '')
layout = layout.replace('        </AuthOutlet>\n', '')
layout = layout.replace('<AdminSidebar />', '<AdminNavigation fontClassName={adminFonts} />')
write("app/(admin)/admin/layout.tsx", layout)

font_source = (SOURCE / "app/layout.tsx").read_text()
font_start = font_source.index('const helvetica = localFont(')
font_end = font_source.index('export const metadata:')
font_source = font_source[font_start:font_end].replace('../fonts/', '../../fonts/')
write("components/app/admin-fonts.ts", 'import localFont from "next/font/local";\n\n' + font_source
      + 'export const adminFonts = `${helvetica.variable} ${iranSans.variable}`;\n')
for font in sorted((SOURCE / "fonts").rglob("*.ttf")):
    copy(str(font.relative_to(SOURCE)))

write("app/(admin)/admin/admin-ui.css", '''.admin-panel {
  --font-sans: var(--font-helvetica), Helvetica, Arial, sans-serif;
  --font-heading: var(--font-helvetica), Helvetica, Arial, sans-serif;
  font-family: var(--font-sans);
}
.admin-panel[lang="fa"] {
  --font-sans: var(--font-iran-sans), IRANSans, Tahoma, sans-serif;
  --font-heading: var(--font-iran-sans), IRANSans, Tahoma, sans-serif;
}
''')

write("components/app/AdminNavigation.tsx", '''"use client";

import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { AdminSidebar } from "@/components/app/AdminSidebar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n/locale-provider";

export function AdminNavigation({ fontClassName }: { fontClassName: string }) {
  const [open, setOpen] = useState(false);
  const { dir, locale, t } = useI18n();
  return (
    <>
      <div className="sticky top-0 hidden h-svh shrink-0 md:block"><AdminSidebar /></div>
      <div className="fixed start-2 top-3 z-40 md:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button aria-label={t("nav.toggleSidebar")} size="icon" variant="outline"><MenuIcon /></Button>
          </SheetTrigger>
          <SheetContent side={dir === "rtl" ? "right" : "left"} lang={locale} dir={dir}
            className={`admin-panel ${fontClassName} w-64 gap-0 p-0`}
            onClick={event => { if ((event.target as HTMLElement).closest("a")) setOpen(false); }}>
            <SheetHeader className="sr-only"><SheetTitle>{t("admin.admin")}</SheetTitle></SheetHeader>
            <AdminSidebar />
          </SheetContent>
        </Sheet>
      </div>
    </>
  );
}
''')

dashboard = (SOURCE / "app/(admin)/admin/page.tsx").read_text()
for href in ["/admin/brand-owner-note", "/admin/brain-canvas"]:
    dashboard, count = re.subn(r'\s*<Button\b[^>]*>\s*<Link href="' + re.escape(href)
                              + r'">[\s\S]*?</Link>\s*</Button>', '', dashboard)
    assert count == 1, (href, count)
dashboard = dashboard.replace('  NotebookPenIcon,\n', '').replace('  CpuIcon,\n', '')
dashboard = dashboard.replace('<Link href=', '<Link prefetch={false} href=')
write("app/(admin)/admin/page.tsx", dashboard)

# Split Add Member into its local-style navigation destination, using the
# already deployed account creation action and brand choices.
write("app/(admin)/admin/members/page.tsx", '''import type { Metadata } from "next";
import { requirePlatformOwner } from "@/features/auth/queries";
import { AddBrandMemberForm } from "@/features/admin/brands/components/AddBrandMemberForm";
import { createAdminClient } from "@/lib/supabase/admin";
import { getI18n } from "@/lib/i18n/get-locale";

export const metadata: Metadata = { title: "Add member" };
export const dynamic = "force-dynamic";

export default async function AdminMembersPage() {
  const { user, profile } = await requirePlatformOwner("/admin/members");
  const { t } = await getI18n();
  const { data, error } = await createAdminClient().from("brands").select("id, name").order("name");
  if (error) throw error;
  const brands = (data ?? []) as Array<{ id: string; name: string }>;
  return (
    <main className="ds-page-gutter min-h-svh bg-background py-10 text-foreground">
      <section className="mx-auto w-full max-w-3xl space-y-6">
        <div>
          <p className="font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">{t("admin.platformOwner")}</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-normal">{t("admin.addMember")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("admin.addMemberLead")} {t("admin.signedInAs", { email: user.email ?? profile.email })}</p>
        </div>
        {brands.length ? <AddBrandMemberForm brains={brands} defaultBrainId={brands[0].id} />
          : <p className="text-sm text-muted-foreground">{t("admin.noBrands")}</p>}
      </section>
    </main>
  );
}
''')

activity_path = "app/(admin)/admin/activity/page.tsx"
activity = (TARGET / activity_path).read_text().replace('            Activity log\n',
    '            {area === "login" ? "Audit login" : "Activity log"}\n')
write(activity_path, activity)

# The old skills actions still support their original inputs; only change the
# board arrangement. Do not copy the newer uploader or its backend behavior.
skills_path = "features/admin/skill-lines/components/SkillLineBoard.tsx"
skills = (TARGET / skills_path).read_text().replace(
    'Add a general skill package, or paste a VIP skill and assign it to a brand.',
    'Choose a skill line, upload its package, then assign it to a brand.').replace(
    "The plugin's", "The plugin&apos;s")
(TARGET / skills_path).write_text(skills)

skills_page = "app/(admin)/admin/skill-lines/page.tsx"
skills = (TARGET / skills_page).read_text().replace(
    'VIP and General are separate columns, split by a divider. Light',
    'General and VIP have separate panels. Light')
write(skills_page, skills)

# Keep the central auth/data adapters separate from the local Nest frontend.
overlay = Path(__file__).resolve().parent / "overlay"
for path in sorted(overlay.rglob("*")):
    if path.is_file():
        write(str(path.relative_to(overlay)), path.read_text())

manifest = sorted(set(FILES))
(TARGET / "central-admin-ui-manifest.json").write_text(json.dumps(manifest, indent=2) + '\n')
print(f"Prepared {len(manifest)} admin presentation files in {TARGET}")
