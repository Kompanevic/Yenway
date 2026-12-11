import ListingFeed from "@/components/ListingFeed";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Сток — YenWay",
  description: "Оригинальные вещи из стока: покупка через YenWay с проверкой."
};

export default function StockPage() {
  return <ListingFeed kind="stock" />;
}
