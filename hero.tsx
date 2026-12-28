// Cinematic home hero: a giant headline sits BEHIND the tower. The tower is drawn twice
// (full scene behind the text, a tower-only slice in front); only the headline letters animate.
import { useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ArrowUpRight } from "lucide-react";
import { projects } from "./inventory";
import { plots } from "./plots/data";
import { Launch } from "./tour/Launch";
import "./hero.css";

const WORD = "FUTURE".split("");

export default function CinemaHero({ Btn }: { Btn: React.ComponentType<{ to: string; children: React.ReactNode }> }) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      // Only the FUTURE letters animate: they rise from below, blurred, and settle sharp.
      const tl = gsap.fromTo(
        gsap.utils.selector(root)(".hcLetter"),
        { yPercent: 60, opacity: 0, filter: "blur(26px)" },
        { yPercent: 0, opacity: 1, filter: "blur(0px)", duration: 1.5, stagger: 0.11, ease: "power2.out", delay: 0.15 },
      );
      return () => {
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
        <p className="hcPre">Build your</p>
        <h1 className="hcWord" aria-label="Future">
          {WORD.map((c, i) => (
            <span key={i} className="hcLetter" aria-hidden="true">{c}</span>
          ))}
        </h1>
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
