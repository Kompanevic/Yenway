import OutfitRules from "@/components/OutfitRules";
import WardrobeStudio from "@/components/WardrobeStudio";

export default function WardrobePage() {
  return (
    <main className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            width: "180vw",
            height: "42vh",
            background:
              "linear-gradient(90deg, transparent 0%, #f7c9c9 14%, #f3f0b8 32%, #c9e8c0 50%, #bfe3e0 68%, #d3c6ef 86%, transparent 100%)",
            transform: "translate(-50%, -50%) rotate(-16deg)",
            opacity: 0.24,
            filter: "blur(45px)"
          }}
        />
      </div>
      <div className="relative max-w-6xl mx-auto px-6 py-16">
        <a href="/" className="text-white/40 text-sm hover:text-white/70 transition-colors">
          ← на главную
        </a>
        <h1 className="font-display text-4xl sm:text-7xl font-bold mt-5 tracking-tight">
          Гардероб
        </h1>
        <p className="text-white/50 mt-3 text-lg max-w-2xl">
          Сфотографируйте вещи по одной — вырежем фон и предложим образ по цвету. Всё считается в
          вашем браузере, фото никуда не отправляются.
        </p>

        <OutfitRules />

        <div className="mt-12">
          <WardrobeStudio />
        </div>
      </div>
    </main>
  );
}
