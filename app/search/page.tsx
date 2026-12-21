import SearchStage from "@/components/SearchStage";

export default function SearchPage() {
  return (
    <main>
      <div className="max-w-6xl mx-auto px-6 pt-8 sm:pt-12 pb-20">
        <SearchStage>
          <a href="/" className="text-white/40 text-sm hover:text-white/70 transition-colors">
            ← на главную
          </a>
          <h1 className="font-display text-4xl sm:text-6xl font-bold mt-5 tracking-tight leading-[1.02]">
            Найти
            <br />
            <span className="text-white/50">вашу вещь</span>
          </h1>
          <p className="text-white/50 mt-5 text-lg max-w-lg">
            Нет ссылки? Пришлите фото, название и свой размер — найдём на площадках и оформим выкуп.
          </p>
        </SearchStage>
      </div>
    </main>
  );
}
