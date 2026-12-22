"use client";
/* eslint-disable @next/next/no-img-element */
// «الأقسام» on the home page (person 2026-12-22): each category is a tile made of its own
// products, so a new product or a new category from the admin draws itself.
import type { CatalogItem, CategoryView } from "./catalog";
import { CategoryIcon } from "./icons";

const count = (n: number) => (n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : n <= 10 ? `${n} منتجات` : `${n} منتجاً`);

export function HomeCategories({ cats, items, onPick }: { cats: CategoryView[]; items: CatalogItem[]; onPick: (id: string) => void }) {
  if (!cats.length) return null;
  return (
    <section className="hc" aria-labelledby="hc-title">
      <div className="hc-head">
        <h2 id="hc-title">الأقسام</h2>
        <button type="button" onClick={() => onPick("all")}>
          عرض الكل
        </button>
      </div>
      <ul className={cats.length % 2 ? "hc-grid is-odd" : "hc-grid"}>
        {cats.map((c, i) => {
          const list = items.filter((x) => x.cat === c.id);
          // background-free photos stand together best
          const pics = [...list.filter((x) => x.cut), ...list.filter((x) => !x.cut)].slice(0, 3);
          return (
            <li key={c.id} data-reveal style={{ "--d": `${Math.min(i, 5) * 70}ms` } as React.CSSProperties}>
              <button type="button" className="hc-tile" onClick={() => onPick(c.id)}>
                <span className="hc-name">
                  <CategoryIcon name={c.icon} />
                  <b>{c.name}</b>
                  <small>{count(list.length)}</small>
                </span>
                <span className={`hc-pics n${pics.length}`} aria-hidden>
                  {pics.map((p) => (
                    <img key={p.key} className={p.cut ? "" : "is-photo"} src={p.img} alt="" width={p.imageSize?.[0]} height={p.imageSize?.[1]} loading="lazy" decoding="async" />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
