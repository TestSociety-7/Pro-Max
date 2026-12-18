/** Choices on the «إرسال إشعار» page (person 2026-12-18: full control). Shared by the page and the server action. */

/** How long a message stays on inside the store (minutes). */
export const SITE_MINUTES = [5, 15, 30, 60, 180, 360, 720, 1440, 4320, 10080];
/** Seconds the banner stays on the customer's screen; 0 = until the customer closes it. */
export const SHOW_SECS = [5, 8, 12, 20, 30, 0];
/** Times one customer sees it, each on a different visit; 0 = every visit. */
export const MAX_VIEWS = [1, 2, 3, 5, 0];
/** Seconds after the customer opens the store before it appears. */
export const DELAY_SECS = [0, 3, 10, 30];
/** Hours Apple/Google keep trying to deliver a phone notification to a phone that is off or offline. */
export const TTL_HOURS = [1, 6, 24, 72, 168];

export function minutesLabel(m: number): string {
  if (m < 60) return `${m} دقيقة`;
  if (m === 60) return "ساعة";
  if (m < 1440) return m === 120 ? "ساعتين" : `${m / 60} ساعات`;
  if (m === 1440) return "يوم";
  if (m === 10080) return "أسبوع";
  return m === 2880 ? "يومين" : `${m / 1440} أيام`;
}
export function hoursLabel(h: number): string {
  return h < 24 ? (h === 1 ? "ساعة" : `${h} ساعات`) : minutesLabel(h * 60);
}
export const secsLabel = (s: number) => (s === 0 ? "حتى يغلقها" : `${s} ثانية`);
export const viewsLabel = (n: number) => (n === 0 ? "كل زيارة" : n === 1 ? "مرة واحدة" : n === 2 ? "مرتين" : `${n} مرات`);
export const delayLabel = (s: number) => (s === 0 ? "فوراً" : `بعد ${s} ث`);
