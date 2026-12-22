import Link from "next/link";
import { IcArrow } from "./icons";

type Row = { href: string; Icon: () => React.JSX.Element; title: string; line?: string; external?: boolean };

/** A titled group of links, one under the other, like a phone's settings screen. */
export function RowGroup({ title, rows, children }: { title: string; rows: Row[]; children?: React.ReactNode }) {
  if (!rows.length && !children) return null;
  return (
    <section className="rows">
      <h2>{title}</h2>
      <div className="rows-box">
        {rows.map(({ href, Icon, title: name, line, external }) => {
          const inside = (
            <>
              <span className="td-ic">
                <Icon />
              </span>
              <span className="td-t">
                <b>{name}</b>
                {line && <small>{line}</small>}
              </span>
              <span className="row-go" aria-hidden>
                <IcArrow />
              </span>
            </>
          );
          return external ? (
            <a key={href} href={href} target="_blank" rel="noopener" className="row">
              {inside}
            </a>
          ) : (
            <Link key={href} href={href} className="row">
              {inside}
            </Link>
          );
        })}
        {children}
      </div>
    </section>
  );
}
