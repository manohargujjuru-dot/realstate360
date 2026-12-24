import { useEffect, useRef, useState } from "react";

const chapters = [
  ["The Vision", "Every Landmark Begins With An Idea", "Thoughtful planning and architectural vision shape the foundation of every exceptional space."],
  ["The Structure", "Where Vision Takes Form", "Precision, engineering and thoughtful construction transform architectural concepts into lasting structures."],
  ["The Architecture", "Designed To Stand Apart", "Every elevation, material and architectural detail contributes to a distinctive living environment."],
  ["The Living", "Spaces Made For Living", "Thoughtfully designed interiors and natural surroundings create spaces that feel welcoming every day."],
];
const models = [0.95, 1.2, 1.45, 1.7];
const photos: [string, number][] = [["tower", 2], ["facade", 2.55], ["room", 3], ["terrace", 3.55]];
const lines = ["M30 350H370", "M110 350V70H250V350", "M250 130H310V350",
  ...[105, 140, 175, 210, 245, 280, 315].map((y) => `M110 ${y}H${y < 140 ? 250 : 310}`),
  "M145 70V350M215 70V350M280 130V350", "M165 350V322H195V350", "M110 45H250M110 38V52M250 38V52"];

// Only opacity, transform and the small line drawing change while scrolling.
export function paint(root: Element, u: number) {
  const fade = (a: number, len: number) => Math.min(1, Math.max(0, (u - a) / len));
  root.querySelectorAll<SVGPathElement>("[data-line]").forEach((el, i) => {
    el.style.strokeDashoffset = String(1 - fade(-0.1 + i * 0.06, 0.2));
  });
  root.querySelector<SVGElement>("svg")!.style.opacity = String(1 - fade(0.85, 0.12));
  root.querySelectorAll<HTMLElement>("[data-model]").forEach((el, i, all) => {
    const next = all[i + 1] ? fade(Number(all[i + 1].dataset.model) + 0.1, 0.05) : 0;
    el.style.opacity = String(fade(Number(el.dataset.model), 0.12) * (1 - next));
  });
  root.querySelectorAll<HTMLElement>("[data-photo]").forEach((el) => {
    const rest = (1 - fade(Number(el.dataset.photo), 0.35)) * 100;
    el.style.transform = `translate3d(0,${rest}%,0)`;
    (el.firstElementChild as HTMLElement).style.transform = `translate3d(0,${-rest}%,0)`;
    el.style.visibility = rest === 100 ? "hidden" : "visible";
  });
  root.querySelector<HTMLElement>(".gs-bar")!.style.transform = `scaleX(${u / 4})`;
}

const query = "(min-width: 900px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)";

export default function GalleryStory() {
  const root = useRef<HTMLElement>(null);
  const [live, setLive] = useState(() => matchMedia(query).matches);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const media = matchMedia(query);
    const change = () => setLive(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);

  useEffect(() => {
    if (!live) return;
    const el = root.current!;
    let frame = 0, start = 0, length = 1;
    const draw = () => {
      frame = 0;
      const u = Math.min(1, Math.max(0, (window.scrollY - start) / length)) * 4;
      paint(el, u);
      setActive(u < 0.9 ? 0 : u < 2 ? 1 : u < 3 ? 2 : 3);
    };
    const scroll = () => { frame ||= requestAnimationFrame(draw); };
    // Measured only when the layout changes, never during scrolling.
    const measure = () => {
      const header = parseFloat(getComputedStyle(el).getPropertyValue("--h")) || 72;
      start = el.getBoundingClientRect().top + window.scrollY - header;
      length = el.offsetHeight - (window.innerHeight - header);
      scroll();
    };
    const resize = new ResizeObserver(measure);
    resize.observe(document.body);
    el.querySelectorAll("img").forEach((img) => img.decode().catch(() => {}));
    window.addEventListener("scroll", scroll, { passive: true });
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", scroll);
      cancelAnimationFrame(frame);
    };
  }, [live]);

  const copy = (i: number) => (
    <div className="gs-copy" key={i}>
      <p className="gs-name">{i + 1} of 4: {chapters[i][0]}</p>
      <h2>{chapters[i][1]}</h2>
      <p>{chapters[i][2]}</p>
    </div>
  );
  if (!live)
    return (
      <section className="folio-story gs-list">
        {["", "study-3", "tower", "room"].map((id, i) => (
          <article key={i}>
            {copy(i)}
            {id ? <img src={`./${id}.webp`} alt={chapters[i][0]} /> : (
              <svg viewBox="0 0 400 400" aria-hidden="true">{lines.map((d) => <path key={d} d={d} />)}</svg>
            )}
          </article>
        ))}
      </section>
    );
  return (
    <section className="folio-story gs" ref={root}>
      <div className="gs-stage">
        <div className="gs-text">{copy(active)}<div className="gs-track"><i className="gs-bar" /></div></div>
        <div className="gs-view">
          <svg viewBox="0 0 400 400" aria-hidden="true">
            {lines.map((d) => <path key={d} d={d} pathLength="1" data-line />)}
          </svg>
          {models.map((at, i) => <img key={at} className="gs-model" src={`./study-${i}.webp`} alt="" data-model={at} />)}
          {photos.map(([id, at]) => (
            <div key={id} className="gs-photo" data-photo={at}><img src={`./${id}.webp`} alt="" /></div>
          ))}
        </div>
      </div>
    </section>
  );
}
