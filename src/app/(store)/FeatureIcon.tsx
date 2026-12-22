/**
 * A line icon for a product feature, picked from its words (person 2026-12-09:
 * no emojis, a more modern look). Same stroke style as the rest of the store.
 */
const P = {
  bolt: "M13 2 4 14h7l-1 8 9-12h-7l1-8z",
  tap: "M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.3 15a1.5 1.5 0 0 1 2.4-1.8L9 16M7 6a4 4 0 0 1 7-2.6",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  leaf: "M5 19c0-8 5-13 15-14-1 10-6 15-14 15M5 19l7-7",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  flame: "M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8a7 7 0 0 0 7 7z",
  drop: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  citrus: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v10M7 12h10M8.5 8.5l7 7M15.5 8.5l-7 7",
  feather: "M20 4c-7 0-12 5-12 12v4M8 16h6c4 0 6-5 6-12M4 20l4-4",
  hook: "M12 3v9a4 4 0 1 1-4 4M9 3h6",
  sofa: "M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 11h18v6H3zM6 17v2M18 17v2",
  brush: "M4 20h8M8 20v-6M5 14h6l1-4H4zM14 4l6 6-5 5",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  heat: "M8 21c-2-3 2-5 0-8s2-5 0-8M12 21c-2-3 2-5 0-8s2-5 0-8M16 21c-2-3 2-5 0-8s2-5 0-8",
  wind: "M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7",
  check: "M5 12.5l4.5 4.5L19 7.5",
};

const RULES: [RegExp, keyof typeof P][] = [
  [/واط|قوة|قوي|طاقة|كهرب/, "bolt"],
  [/شاشة|لمس|زر|تشغيل/, "tap"],
  [/برنامج|برامج/, "grid"],
  [/كيلو|يتحمّل|يتحمل|متين|ألمنيوم/, "shield"],
  [/مطر|مقاوم للماء/, "drop"],
  [/أسرع|سريع|وقت|دقائق|ساعة|كل يوم/, "clock"],
  [/صحي|زيت/, "leaf"],
  [/زجاج|حرار|نار|سخ/, "flame"],
  [/عصير|برتقال|ليمون|رمان|فواكه|فاكهة/, "citrus"],
  [/خزان|ماء|سائل/, "drop"],
  [/تنظيف|نظيف|أنيق|لون/, "sparkle"],
  [/خفيف|وزن|محمول/, "feather"],
  [/حامل|تعليق|حائط/, "hook"],
  [/كنب|سيارة/, "sofa"],
  [/فرشاة|رأس/, "brush"],
  [/أمان|آمن|حماية|كفالة/, "shield"],
  [/تجفيف|نشر|غسيل|دافئ/, "wind"],
  [/حرارة|تدفئة/, "heat"],
];

export type FeatureIconName = keyof typeof P;
/** Picked on the server from the Arabic words, so every language gets the same icon. */
export const iconFor = (text: string): FeatureIconName => RULES.find(([re]) => re.test(text))?.[1] ?? "check";

export function FeatureIcon({ name }: { name: FeatureIconName }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[name]} />
    </svg>
  );
}
