// Four short promises in one strip, right under the categories (person 2026-12-23).
import { CashIcon, HeadsetIcon, ShieldIcon, VanIcon } from "./icons";
import { t } from "./lang";

const PERKS = [
  { icon: <CashIcon />, title: "ادفع عند الاستلام", text: "نقداً، بدون بطاقة" },
  { icon: <VanIcon />, title: "توصيل سريع", text: "للداخل والضفة" },
  { icon: <ShieldIcon />, title: "ضمان ومتابعة", text: "معك بعد الشراء" },
  { icon: <HeadsetIcon />, title: "دعم فني 24/7", text: "نجاوب على أسئلتك" },
];

/** Each icon sits on a tile cut like the P of the logo. */
export function Perks() {
  return (
    <ul className="pk" data-reveal>
      {PERKS.map((p) => (
        <li key={p.title}>
          <i>{p.icon}</i>
          <span>
            <b>{t(p.title)}</b>
            <small>{t(p.text)}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}
