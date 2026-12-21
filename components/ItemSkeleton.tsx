// Заглушка страницы вещи — повторяет её раскладку (см. ListingDetail).
export default function ItemSkeleton() {
  return (
    <main aria-busy className="max-w-5xl mx-auto px-6 py-16">
      <div className="h-5 w-24 rounded-md shimmer" />
      <div className="mt-6 grid md:grid-cols-2 gap-10">
        <div className="aspect-square rounded-3xl shimmer" />
        <div>
          <div className="h-10 w-4/5 rounded-xl shimmer" />
          <div className="mt-5 h-8 w-40 rounded-full shimmer" />
          <div className="mt-6 space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-6 rounded-md shimmer" />
            ))}
          </div>
          <div className="mt-7 h-10 w-44 rounded-xl shimmer" />
        </div>
      </div>
    </main>
  );
}
