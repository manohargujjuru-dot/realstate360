// Cinematic home hero: a giant headline sits BEHIND the tower. The tower is drawn twice
// (full scene behind the text, a tower-only slice in front); only the headline letters animate.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ArrowUpRight } from "lucide-react";
import { projects } from "../data/inventory";
import { plots } from "../plots/data";
import { Launch } from "../tour/Launch";
import "../styles/hero.css";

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
      // Only the HOME letters animate, and the animation is tied to the scroll: as the hero rises into
      // view the letters come in one after another (H, O, M, E) and are complete by the time it is centred.
      const tl = gsap.fromTo(
        gsap.utils.selector(root)(".hcLetter"),
        { yPercent: 60, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          ease: "none",
          duration: 1,
          stagger: 0.22,
          scrollTrigger: { trigger: root.current, start: "top 96%", end: "top 28%", scrub: 1 },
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
    <section ref={root} className="hero hc" aria-label="AG Builders">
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
      <Link className="hcPlots" to="/properties/meadows" aria-label="The Meadows - planned plots">
        {["meadows", "plots-aerial", "plots-plan"].map((id, i) => (
          <img key={id} className="hcPlotImg" style={{ animationDelay: i * 4 + "s" }} src={"./" + id + ".webp"} alt="" loading="lazy" decoding="async" />
        ))}
        <span className="hcPlotTag"><b>The Meadows</b><small>Planned plots</small></span>
      </Link>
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
