// «Перелёт» фото: из карточки в ленте — на своё место на странице вещи.
// Копия фото появляется поверх карточки в момент нажатия, ждёт, пока страница
// загрузится, и долетает до галереи.
interface Flight {
  id: string;
  img: HTMLImageElement;
  rect: DOMRect;
}

let pending: Flight | null = null;

function place(img: HTMLElement, r: { left: number; top: number; width: number; height: number }) {
  Object.assign(img.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
}

function drop() {
  pending?.img.remove();
  pending = null;
  window.removeEventListener("wheel", drop);
  window.removeEventListener("touchmove", drop);
}

export function rememberPhoto(e: React.MouseEvent<HTMLElement>, id: string) {
  // Открытие в новой вкладке — не переход.
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const from = e.currentTarget.querySelector("img");
  if (!from?.naturalWidth) return;
  drop();
  const rect = from.getBoundingClientRect();
  const img = document.createElement("img");
  img.src = from.currentSrc || from.src;
  img.alt = "";
  // Под шапкой (z-40), чтобы не перекрывать её.
  img.style.cssText = "position:fixed;z-index:35;pointer-events:none;object-fit:cover;border-radius:16px;transform-origin:0 0";
  place(img, rect);
  document.body.appendChild(img);
  const flight = { id, img, rect };
  pending = flight;
  // Начали листать, не дождавшись, или страница не открылась — убираем.
  window.addEventListener("wheel", drop, { passive: true });
  window.addEventListener("touchmove", drop, { passive: true });
  setTimeout(() => pending === flight && drop(), 6000);
}

export function landPhoto(id: string, target: HTMLElement) {
  if (pending?.id !== id) return drop();
  const { img, rect } = pending;
  pending = null;
  drop();
  target.style.opacity = "0";
  // Next прокручивает страницу наверх уже после монтирования — меряем в следующем кадре.
  requestAnimationFrame(() => {
    const box = target.getBoundingClientRect();
    // Страница ещё «въезжает» (см. app/template.tsx) — вычитаем этот сдвиг.
    const page = target.closest("[data-page]");
    const shift = new DOMMatrix(page ? getComputedStyle(page).transform : "none");
    const to = { left: box.left - shift.m41, top: box.top - shift.m42, width: box.width, height: box.height };
    place(img, to);
    img.style.borderRadius = "24px";
    const fly = img.animate(
      [
        { transform: `translate(${rect.left - to.left}px, ${rect.top - to.top}px) scale(${rect.width / to.width}, ${rect.height / to.height})` },
        { transform: "none" }
      ],
      { duration: 620, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
    );
    const finish = () => {
      target.style.opacity = "";
      img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 80, fill: "both" }).finished.finally(() => img.remove());
    };
    fly.finished.then(finish, finish);
    // Прокрутили во время полёта — не даём фото «висеть» отдельно от страницы.
    window.addEventListener("scroll", () => fly.playState === "running" && fly.finish(), { once: true, passive: true });
  });
}
