import type { Metadata } from "next";
import Script from "next/script";
import { installBootstrap } from "@/lib/pwa-install";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "generative-loaders/styles.css";
import "./globals.css";

import { AppTheme } from "@/components/layout/AppTheme";
import { PwaInstallButton } from "@/components/app/PwaInstallButton";
import { StaleDeploymentGuard } from "@/components/stale-deployment-guard";
import { localeDir } from "@/lib/i18n/config";
import { getRequestLocale } from "@/lib/i18n/get-locale";
import { LocaleProvider } from "@/lib/i18n/locale-provider";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const helvetica = localFont({
  src: [
    {
      path: "../fonts/helvetica/Helvetica-Light.ttf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../fonts/helvetica/Helvetica-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/helvetica/Helvetica-Bold.ttf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../fonts/helvetica/Helvetica-Oblique.ttf",
      weight: "400",
      style: "italic",
    },
    {
      path: "../fonts/helvetica/Helvetica-BoldOblique.ttf",
      weight: "700",
      style: "italic",
    },
  ],
  variable: "--font-helvetica",
  display: "swap",
});

const iranSans = localFont({
  src: [
    {
      path: "../fonts/iran-sans/IRANSansFaNum-UltraLight.ttf",
      weight: "200",
      style: "normal",
    },
    {
      path: "../fonts/iran-sans/IRANSansFaNum-Light.ttf",
      weight: "300",
      style: "normal",
    },
    {
      path: "../fonts/iran-sans/IRANSansFaNum-Regular.ttf",
      weight: "400",
      style: "normal",
    },
    {
      path: "../fonts/iran-sans/IRANSansFaNum-Medium.ttf",
      weight: "500",
      style: "normal",
    },
    {
      path: "../fonts/iran-sans/IRANSansFaNum-Bold.ttf",
      weight: "700",
      style: "normal",
    },
    {
      path: "../fonts/iran-sans/IRANSansFaNum-Black.ttf",
      weight: "900",
      style: "normal",
    },
  ],
  variable: "--font-iran-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bextudio Platform",
  description: "Bextudio Platform MVP foundation",
  applicationName: "bextudio",
  icons: { apple: [{ url: "/pwa-icon/180", sizes: "180x180", type: "image/png" }] },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "bextudio",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getRequestLocale();
  const dir = localeDir(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      className={`${helvetica.variable} ${iranSans.variable} ${geistMono.variable} h-full`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full bg-background text-foreground antialiased"
      >
        <Script id="bextudio-install" strategy="beforeInteractive">{installBootstrap}</Script>
        <LocaleProvider locale={locale}>
          <AppTheme>
            <StaleDeploymentGuard />
            <header
              data-pwa-install-banner
              className="relative z-40 flex w-full justify-center border-b border-primary/15 bg-background/90 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-xl md:hidden"
            >
              <PwaInstallButton />
            </header>
            {children}
          </AppTheme>
        </LocaleProvider>
      </body>
    </html>
  );
}
