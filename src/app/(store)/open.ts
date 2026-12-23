// How the parts of the store talk to each other: open a page, pick a product to order.

/** Tells the app bar which page is on screen ("home" or a product). */
export const VIEW_EVENT = "promax:view";
const OPEN_EVENT = "promax:open-product";
/** Shows the favourites in the product list, or the part of it named in `detail`; "home" shows them all without going there. */
export const FAV_VIEW = "promax:fav-view";
/** Which part of the home page the customer picked: "fav" or "all". */
export const TAB_EVENT = "promax:tab";

/**
 * Open a product page (handled by ProductPages). With `from` (the tapped photo), that photo grows
 * into the product page's big picture during the page change (person 2026-12-17).
 */
export function openProduct(key: string, from?: Element | null) {
  if (from instanceof HTMLElement && from.offsetParent) {
    from.style.viewTransitionName = "pm-pic";
    document.documentElement.dataset.morph = "1";
  }
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: key }));
}
export function onOpenProduct(fn: (key: string) => void) {
  const h = (e: Event) => fn(String((e as CustomEvent).detail));
  window.addEventListener(OPEN_EVENT, h);
  return () => window.removeEventListener(OPEN_EVENT, h);
}

/** Tells the order form which product the customer wants. */
export const ITEM_EVENT = "promax:item";
/** "salad", "rack", "bundle", "cart", or the id of a product added from the admin. */
export function chooseItem(item: string) {
  // on the home page the order form stays hidden until the customer starts an order
  document.documentElement.dataset.checkout = "1";
  window.dispatchEvent(new CustomEvent(ITEM_EVENT, { detail: item }));
}

/** Down to the product list. */
export const toGrid = (smooth = true) =>
  setTimeout(() => document.querySelector(".pl-head")?.scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" }), 60);
