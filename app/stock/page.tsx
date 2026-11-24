import ListingFeed from "@/components/ListingFeed";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "FAKE — YenWay",
  description: "Оригинальные вещи FAKE: покупка через YenWay с проверкой."
};

export default function StockPage() {
  return <ListingFeed kind="stock" />;
}
