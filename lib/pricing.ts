import { RegionKey } from "./regions";

/**
 * Курсы и тарифы. Обновляй только эти константы — остального в проекте
 * трогать не нужно. null = ещё не задано, на сайте покажется
 * "уточняется индивидуально".
 */

export const MANUAL_REGIONS: RegionKey[] = ["europe"];
export const MANAGER_TELEGRAM = "yenwayceo";

export function isManualRegion(region: RegionKey): boolean {
  return MANUAL_REGIONS.includes(region);
}

// Ставка доставки для подписи «оплачивается отдельно»: «1800 ₽/кг», у Китая — диапазон.
export function deliveryRateLabel(region: RegionKey): string | null {
  if (region === "china") {
    const r = CHINA_DELIVERY_TIERS.map((t) => t.ratePerKg);
    return `${Math.min(...r)}–${Math.max(...r)} ₽/кг`;
  }
  const rate = DELIVERY_PER_KG_RUB[region];
  if (rate != null && region === "japan") return `${rate} ₽/кг, экспресс ${JAPAN_EXPRESS_PER_KG_RUB}+ ₽/кг`;
  return rate != null ? `${rate} ₽/кг` : null;
}

// Есть ли тариф доставки за кг (США — доставка считается индивидуально).
export function hasDeliveryTariff(region: RegionKey): boolean {
  return region === "china" || DELIVERY_PER_KG_RUB[region] != null;
}

// Курс валюты площадки к рублю (сколько RUB стоит 1 единица валюты)
// Для Японии здесь базовый курс, по цене вещи он уточняется в JPY_RATE_TIERS.
export const EXCHANGE_RATES: Record<RegionKey, number | null> = {
  japan: 0.69,
  korea: 0.08,
  china: 13.9,
  usa: 97,
  europe: null
};

// Япония: курс может зависеть от цены вещи в иенах (дешевле вещь — курс выше).
// Сейчас один курс для любой цены.
export const JPY_RATE_TIERS: { below: number; rate: number }[] = [{ below: Infinity, rate: 0.69 }];

// Курс для страны с учётом цены вещи (в валюте площадки).
export function exchangeRate(region: RegionKey, amount?: number | null): number | null {
  if (region === "japan" && amount != null && amount > 0) {
    return (JPY_RATE_TIERS.find((t) => amount < t.below) ?? JPY_RATE_TIERS[JPY_RATE_TIERS.length - 1]).rate;
  }
  return EXCHANGE_RATES[region];
}

export const CURRENCIES = ["JPY", "CNY", "KRW", "USD", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const CURRENCY_REGION: Record<Currency, RegionKey> = {
  JPY: "japan",
  CNY: "china",
  KRW: "korea",
  USD: "usa",
  EUR: "europe"
};

// Только по курсу, без доставки и комиссий. null — курс для валюты не задан.
export function convertToRub(amount: number, currency: Currency): number | null {
  const rate = exchangeRate(CURRENCY_REGION[currency], amount);
  return rate == null ? null : Math.round(amount * rate);
}

// Комиссия сервиса, ₽ — фиксированная сумма (не %)
export const COMMISSION_RUB: Record<RegionKey, number | null> = {
  japan: 800, // любая японская площадка — в расчёт берём верхнюю границу
  korea: 600,
  china: 400,
  usa: 3200,
  europe: null
};

// Mercari — та же комиссия, что и у остальных японских площадок
export const MERCARI_COMMISSION_RUB = 800;

// Япония: комиссия 400–800 ₽ — на сайте показываем диапазон, в расчёте
// максимум, точную сумму уточняет менеджер.
export const JAPAN_COMMISSION_MIN_RUB = 400;

// Комиссия для подписи на сайте: у Японии — диапазон.
export function commissionLabel(region: RegionKey): string | null {
  if (region === "japan") return `${JAPAN_COMMISSION_MIN_RUB}–${COMMISSION_RUB.japan} ₽`;
  const c = COMMISSION_RUB[region];
  return c != null ? `${c} ₽` : null;
}

// Сбор сервиса: +8% к итоговой сумме расчёта (во всех странах).
export const SERVICE_MARKUP = 0.08;

export const INSURANCE_RUB: Record<RegionKey, number | null> = {
  japan: 150,
  china: 200,
  korea: 300,
  usa: null,
  europe: null
};

export const SERVICE_FEE_RUB: Record<RegionKey, number | null> = {
  japan: 200,
  china: null,
  korea: null,
  usa: null,
  europe: null
};

// Доставка — фиксированная ставка за кг (Япония, Корея)
export const DELIVERY_PER_KG_RUB: Partial<Record<RegionKey, number>> = {
  japan: 2300,
  korea: 1500
};

// Япония: экспресс-доставка (только в тарифах, в расчёт не входит).
export const JAPAN_EXPRESS_PER_KG_RUB = 4000;

export const DELIVERY_DAYS: Partial<Record<RegionKey, string>> = {
  japan: "25–30 дней, со склада",
  korea: "20–25 дней до Москвы"
};

// Доставка из Китая — три тарифа на выбор, ставка за кг
export interface ChinaDeliveryTier {
  id: string;
  label: string;
  ratePerKg: number;
  days: string;
}

export const CHINA_DELIVERY_TIERS: ChinaDeliveryTier[] = [
  { id: "standard", label: "Стандарт", ratePerKg: 800, days: "20–25 дней" },
  { id: "fast", label: "Быстрая", ratePerKg: 1200, days: "10–15 дней" },
  { id: "express", label: "Экспресс", ratePerKg: 3000, days: "1–4 дня" }
];

export const CUSTOMS_NOTE = "Возможны таможенные пошлины — около 15% от суммы заказа, оплачиваются дополнительно.";

function getCommissionRub(region: RegionKey, sourceUrl: string): number | null {
  if (region === "japan") {
    try {
      if (new URL(sourceUrl).hostname.includes("mercari")) return MERCARI_COMMISSION_RUB;
    } catch {
      // ignore, fall through to base rate
    }
  }
  return COMMISSION_RUB[region];
}

function getDelivery(
  region: RegionKey,
  weightKg: number | null,
  chinaTierId: string | undefined
): { deliveryRUB: number | null; deliveryDays: string | null } {
  if (region === "china") {
    const tier = CHINA_DELIVERY_TIERS.find((t) => t.id === chinaTierId) ?? CHINA_DELIVERY_TIERS[0];
    return {
      deliveryRUB: weightKg != null ? Math.round(tier.ratePerKg * weightKg) : null,
      deliveryDays: tier.days
    };
  }
  const ratePerKg = DELIVERY_PER_KG_RUB[region];
  return {
    deliveryRUB: ratePerKg != null && weightKg != null ? Math.round(ratePerKg * weightKg) : null,
    deliveryDays: DELIVERY_DAYS[region] ?? null
  };
}

export interface PriceBreakdown {
  itemPriceLocal: number | null;
  itemPriceRUB: number | null;
  commissionRUB: number | null;
  insuranceRUB: number | null;
  serviceFeeRUB: number | null;
  deliveryRUB: number | null;
  deliveryDays: string | null;
  // Доставка и комиссия, вписанные вручную (США, Европа — только в админке).
  extraRUB: number;
  // Сбор сервиса SERVICE_MARKUP от суммы всех пунктов.
  markupRUB: number | null;
  totalRUB: number | null;
  hasIndividualParts: boolean;
  isEstimate: boolean;
}

export function calculatePrice(
  itemPriceLocal: number | null,
  region: RegionKey,
  sourceUrl: string,
  weightKg: number | null,
  chinaTierId?: string,
  // Курс вручную (админка: любая валюта, США/Европа без заданного курса).
  rateOverride?: number | null,
  extraRUB = 0
): PriceBreakdown {
  const rate = rateOverride ?? exchangeRate(region, itemPriceLocal);
  const commissionRUB = getCommissionRub(region, sourceUrl);
  const insuranceRUB = INSURANCE_RUB[region];
  const serviceFeeRUB = SERVICE_FEE_RUB[region];
  const { deliveryRUB, deliveryDays } = getDelivery(region, weightKg, chinaTierId);
  const hasIndividualParts = [commissionRUB, insuranceRUB, serviceFeeRUB, deliveryRUB].some(
    (v) => v == null
  );

  if (itemPriceLocal == null || Number.isNaN(itemPriceLocal) || rate == null) {
    return {
      itemPriceLocal: null,
      itemPriceRUB: null,
      commissionRUB,
      insuranceRUB,
      serviceFeeRUB,
      deliveryRUB,
      deliveryDays,
      extraRUB,
      markupRUB: null,
      totalRUB: null,
      hasIndividualParts,
      isEstimate: true
    };
  }

  const itemPriceRUB = Math.round(itemPriceLocal * rate);
  const subtotal = [itemPriceRUB, commissionRUB, insuranceRUB, serviceFeeRUB, deliveryRUB, extraRUB]
    .filter((v): v is number => v != null)
    .reduce((a, b) => a + b, 0);
  const markupRUB = Math.round(subtotal * SERVICE_MARKUP);
  const totalRUB = subtotal + markupRUB;

  return {
    itemPriceLocal,
    itemPriceRUB,
    commissionRUB,
    insuranceRUB,
    serviceFeeRUB,
    deliveryRUB,
    deliveryDays,
    extraRUB,
    markupRUB,
    totalRUB,
    hasIndividualParts,
    isEstimate: false
  };
}
