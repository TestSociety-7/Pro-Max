"use client";
/* eslint-disable @next/next/no-img-element */
// Trial shapes for the home banner (not published): ?bn=1..6
import { useEffect, useState } from "react";
import "./lab.css";
const P = [
  { k: "salad", a: "سلطة أطيب.", w: "سلطة", n: "قطاعة السلطات", p: "250", o: "300", s: "/product/black-1122.webp", pos: "50% 22%", c: "/product/cut-black-700.webp" },
  { k: "vac", a: "بيت أنظف.", w: "نظافة", n: "مكنسة كهربائية 2500W", p: "270", s: "/product/vacuum/home-1122.webp", pos: "62% 40%" },
  { k: "fry", a: "أكل أخف.", w: "مقلى", n: "مقلى صحي", p: "420", s: "/product/fryer/basket-1122.webp", pos: "50% 30%" },
  { k: "jui", a: "عصير طازج.", w: "عصير", n: "عصارة بطيئة", p: "400", o: "420", s: "/product/juicer/kitchen-1122.webp", pos: "60% 50%" },
  { k: "cook", a: "طبخ أسهل.", w: "طبخ", n: "غاز كهربائي", p: "100", s: "/product/cooker/wok-1122.webp", pos: "50% 45%" },
  { k: "min", a: "كبة بالبيت.", w: "كبة", n: "مفرمة اللحمة", p: "480", o: "520", s: "/product/mincer/kofta-1122.webp", pos: "50% 60%" },
];
type I = (typeof P)[number];
const Pr = ({ i }: { i: I }) => (<span className="lb-pr">{i.o && <s>{i.o} ₪</s>}<b>{i.p} ₪</b></span>);
const Img = ({ i, r }: { i: I; r?: string }) => <img src={i.s} alt="" style={{ objectPosition: i.pos }} data-r={r} />;
const Buy = () => <button type="button" className="btn btn-primary">اطلب الآن</button>;
const Dots = () => <div className="lb-dots">{P.map((x, j) => <i key={x.k} className={j ? "" : "on"} />)}</div>;
export function BannerLab({ children }: { children: React.ReactNode }) {
  const [v, setV] = useState("");
  useEffect(() => setV(new URLSearchParams(location.search).get("bn") ?? ""), []);
  const f = P[0];
  if (v === "1") return (
    <section className="lb l1">
      <div className="l1-rail">{[P[1], f, P[2]].map((i, j) => <div key={i.k} className={`l1-c c${j}`}><Img i={i} /></div>)}</div>
      <div className="l1-t"><h2>{f.a}</h2><div className="l1-b"><div><p>{f.n}</p><Pr i={f} /></div><Buy /></div></div>
      <Dots />
    </section>);
  if (v === "2") return (
    <section className="lb l2">
      <h2 className="l2-w"><span>سلطة</span> <span>أطيب</span></h2>
      <img className="l2-p" src={f.c} alt="" />
      <div className="l2-b"><div><p>{f.n}</p><Pr i={f} /></div><Buy /></div>
      <Dots />
    </section>);
  if (v === "3") return (
    <section className="lb l3">
      <div className="l3-r">{P.slice(0, 5).map((i, j) => <div key={i.k} className={`l3-s${j ? "" : " on"}`}><Img i={i} />{!j && <div className="l3-t"><h2>{i.a}</h2><p>{i.n}</p><Pr i={i} /><Buy /></div>}</div>)}</div>
    </section>);
  if (v === "4") return (
    <section className="lb l4">
      <div className="l4-m"><div className="l4-t"><h2>سلطة<br />أطيب.</h2><p>{f.n}</p><Pr i={f} /><Buy /></div><div className="l4-a"><Img i={f} /></div></div>
      <div className="l4-h">{P.map((i, j) => <span key={i.k} className={j ? "" : "on"}><Img i={i} /></span>)}</div>
    </section>);
  if (v === "5") return (
    <section className="lb l5">
      {P.slice(0, 5).map((i, j) => <div key={i.k} className={`l5-x x${j}`}><Img i={i} /><div><h2>{j ? i.n.replace(" 2500W", "") : i.a}</h2>{!j && <p>{i.n}</p>}<Pr i={i} />{!j && <Buy />}</div></div>)}
    </section>);
  if (v === "6") return (
    <section className="lb l6">
      <div className="l6-c">
        <div className="l6-i"><Img i={f} /></div>
        <div className="l6-p"><div className="l6-l"><h2>{f.n}</h2><p>شامل التوصيل، والدفع عند الاستلام</p></div>
          <div className="l6-n"><b>{f.p} <small>₪</small></b><span><s>{f.o} ₪</s><em>وفّر 50 ₪</em></span><Buy /></div></div>
      </div>
      <Dots />
    </section>);
  return children;
}
