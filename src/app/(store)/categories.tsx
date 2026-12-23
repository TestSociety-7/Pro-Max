"use client";
/* eslint-disable @next/next/no-img-element */
// «الأقسام»: each category is a photo of its own first product, so a new one draws itself.
import type { CatalogItem, CategoryView } from "./catalog";
import { CategoryIcon } from "./icons";
import { t } from "./lang";
import { Photo } from "./Photo";

export const countText = (n: number) => (n === 1 ? t("منتج واحد") : n === 2 ? t("منتجان") : n <= 10 ? t("{0} منتجات", n) : t("{0} منتجاً", n));

export function HomeCategories({ cats, items, onPick }: { cats: CategoryView[]; items: CatalogItem[]; onPick: (id: string) => void }) {
  if (!cats.length) return null;
  return (
    <section className="gc" aria-labelledby="gc-title">
      <header className="sec-head">
        <h2 id="gc-title">{t("الأقسام")}</h2>
      </header>
      <ul className={cats.length > 2 ? "gc-row is-many" : "gc-row"}>
        {cats.map((c) => {
          const mine = items.filter((x) => x.cat === c.id);
          const p = mine.find((x) => !x.cut) ?? mine[0];
          return (
            <li key={c.id} data-reveal>
              <button type="button" onClick={() => onPick(c.id)}>
                <span className={`gc-pic${p.cut ? " is-cut" : ""}`}>
                  <Photo src={p.img} w={p.imageSize[0]} h={p.imageSize[1]} frame={0.8} cut={p.cut} />
                  <i><CategoryIcon name={c.icon} size={20} /></i>
                </span>
                <b>{c.name}</b>
                <small>{countText(mine.length)}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
