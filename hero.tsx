// Cinematic home hero: a giant headline sits BEHIND the tower. The tower is drawn twice
// (full scene behind the text, a tower-only slice in front); only the headline letters animate.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ArrowUpRight } from "lucide-react";
import { projects } from "./inventory";
import { plots } from "./plots/data";
import { Launch } from "./tour/Launch";
import "./hero.css";

const WORD = "HOME".split("");
const NEXT = ["Address", "Investment", "Plot", "Sea view", "Villa", "Apartment", "Neighbourhood"];

export default function CinemaHero({ Btn }: { Btn: React.ComponentType<{ to: string; children: React.ReactNode }> }) {
  const root = useRef<HTMLElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setN((v) => (v + 1) % NEXT.length), 2600);
    return () => clearInterval(t);
  }, []);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      // Only the HOME letters animate: they rise from below, blurred, and settle sharp.
      const tl = gsap.fromTo(
        gsap.utils.selector(root)(".hcLetter"),
        { yPercent: 60, opacity: 0, filter: "blur(26px)" },
        {
          yPercent: 0,
          opacity: 1,
          filter: "blur(0px)",
          duration: 1.5,
          stagger: 0.11,
          ease: "power2.out",
          delay: 0.15,
          // plays when the hero actually comes into view (it sits below the opening film)
          scrollTrigger: { trigger: root.current, start: "top 72%", once: true },
        },
      );
      return () => {
        tl.scrollTrigger?.kill();
        tl.kill();
      };
    }, root);
    return () => mm.revert();
  }, []);

  const img = (cls: string) => (
    <div className={"hcImg " + cls} aria-hidden="true">
      <div className="hcScroll">
        <div className="hcBreath">
          <div className="hcZ">
            <img src="./sky.webp" alt="" fetchPriority="high" draggable={false} />
          </div>
        </div>
      </div>
    </div>
  );
  return (
    <section ref={root} className="hero hc" aria-label="Avara Builders">
      <div className="hcSky" aria-hidden="true">{img("hcBack")}</div>
      <div className="hcWordBox hcPar0">
        <p className="hcPre">Find your</p>
        <h1 className="hcWord" aria-label="Home">
          {WORD.map((c, i) => (
            <span key={i} className="hcLetter" aria-hidden="true">{c}</span>
          ))}
        </h1>
        <p className="hcSub" aria-live="off">
          <span>Your</span>
          <em key={n}>{NEXT[n]}</em>
        </p>
      </div>
      <div className="hcSky hcFrontBox hcPar" aria-hidden="true">{img("hcFront")}</div>
      <ul className="hcStats">
        <li className="hcStat"><b>{projects.length}</b><span>Developments</span></li>
        <li className="hcStat"><b>{plots.length}</b><span>Plots with 360° views</span></li>
        <li className="hcStat"><b>360°</b><span>Virtual site visits</span></li>
      </ul>
      <div className="hcCtas">
        <Btn to="/properties">Find a home</Btn>
        <Launch project="horizon" className="heroTour" />
        <Link className="hcLink" to="/projects">
          Our developments <ArrowUpRight size={16} />
        </Link>
      </div>
    </section>
  );
}
