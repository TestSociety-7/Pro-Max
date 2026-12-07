/**
 * The order form opens as a sheet over the page (person 2026-12-07: easier checkout,
 * everything in view). html[data-sheet] shows it; the phone's Back button closes it.
 */
export function openCheckout() {
  const d = document.documentElement;
  d.dataset.checkout = "1";
  if (d.dataset.sheet) return;
  d.dataset.sheet = "1";
  if (location.hash !== "#order") {
    history.pushState({ pmSheet: 1 }, "", "#order");
  }
  requestAnimationFrame(() => {
    const el = document.getElementById("order");
    if (el) el.scrollTop = 0;
    el?.querySelector<HTMLElement>(".order-head h2")?.focus({ preventScroll: true });
  });
}

export function closeCheckout() {
  const d = document.documentElement;
  if (!d.dataset.sheet) return;
  delete d.dataset.sheet;
  if (location.hash === "#order") {
    if (history.state?.pmSheet) history.back();
    else history.replaceState(history.state, "", location.pathname + location.search);
  }
}
