// Four short promises in one strip, right under the categories (person 2026-12-23).
import { CashIcon, HeadsetIcon, ShieldIcon, VanIcon } from "./icons";
import { t } from "./lang";

const PERKS = [
  { icon: <CashIcon />, text: "الدفع عند الاستلام" },
  { icon: <VanIcon />, text: "توصيل سريع للداخل والضفة" },
  { icon: <ShieldIcon />, text: "ضمان ومتابعة" },
  { icon: <HeadsetIcon />, text: "دعم فني 24/7" },
];

export function Perks() {
  return (
    <ul className="pk" data-reveal>
      {PERKS.map((p) => (
        <li key={p.text}>
          {p.icon}
          <span>{t(p.text)}</span>
        </li>
      ))}
    </ul>
  );
}
