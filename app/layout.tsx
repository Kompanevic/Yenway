import type { Metadata, Viewport } from "next";
import "@fontsource-variable/unbounded";
import "./globals.css";
import TopLoader from "@/components/TopLoader";
import SiteHeader from "@/components/SiteHeader";
import TelegramMiniApp from "@/components/TelegramMiniApp";
import MiniAppTabBar from "@/components/MiniAppTabBar";
import CookieConsent from "@/components/CookieConsent";
import MiniAppSplash from "@/components/MiniAppSplash";
import { SITE_URL } from "@/lib/site";
import { THEME_BG, THEME_SCRIPT } from "@/lib/theme";

const title = "YenWay — заказ вещей из Японии, Европы, США, Китая и Кореи";
const description =
  "YenWay помогает заказать вещи с зарубежных площадок Японии, Европы, США, Китая и Кореи: расчёт стоимости, страховка и доставка.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  openGraph: { title, description, siteName: "YenWay", locale: "ru_RU", type: "website" }
};

export const viewport: Viewport = { themeColor: THEME_BG.dark };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Тему до гидрации ставит THEME_SCRIPT — отличие атрибута от сервера ожидаемо.
    <html lang="ru" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="bg-ink text-white antialiased">
        <MiniAppSplash />
        <TelegramMiniApp />
        <TopLoader />
        <SiteHeader />
        {children}
        <MiniAppTabBar />
        <CookieConsent />
      </body>
    </html>
  );
}
