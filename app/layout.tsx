import type { Metadata } from "next";
import "@fontsource-variable/unbounded";
import "./globals.css";
import TopLoader from "@/components/TopLoader";
import SiteHeader from "@/components/SiteHeader";
import TelegramMiniApp from "@/components/TelegramMiniApp";
import MiniAppTabBar from "@/components/MiniAppTabBar";
import CookieConsent from "@/components/CookieConsent";
import MiniAppSplash from "@/components/MiniAppSplash";
import { SITE_URL } from "@/lib/site";

const title = "YenWay — заказ вещей из Японии, Европы, США, Китая и Кореи";
const description =
  "YenWay помогает заказать вещи с зарубежных площадок Японии, Европы, США, Китая и Кореи: расчёт стоимости, страховка и доставка.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  openGraph: { title, description, siteName: "YenWay", locale: "ru_RU", type: "website" }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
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
