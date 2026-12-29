// Public contact details + sales agents. The owner edits them in CRM > Settings > Website contact;
// until then the demo details from the server are shown (and labelled as sample details).
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, Mail, MapPin, MessageCircle, Phone, X } from "lucide-react";

export type SiteContact = {
  demo?: boolean;
  phone: string;
  phone2: string;
  whatsapp: string;
  email: string;
  address: string;
  hours: string;
  agents: { name: string; role: string; phone: string; email: string }[];
};
const FALLBACK: SiteContact = {
  demo: true,
  phone: "9000000001",
  phone2: "",
  whatsapp: "9000000001",
  email: "hello@avara-demo.example",
  address: "Visakhapatnam, India",
  hours: "Mon to Sat, 9:30 am to 6:30 pm",
  agents: [
    { name: "Demo Agent One", role: "Senior Sales Advisor", phone: "9000000002", email: "agent1@avara-demo.example" },
    { name: "Demo Agent Two", role: "Site Visit Coordinator", phone: "9000000003", email: "agent2@avara-demo.example" },
  ],
};
let cache: SiteContact | null = null;
let pending: Promise<SiteContact> | null = null;
function load(force = false): Promise<SiteContact> {
  if (cache && !force) return Promise.resolve(cache);
  return (pending ||= fetch("/api/public/contact", { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((d: SiteContact) => (cache = { ...FALLBACK, ...d, agents: d.agents || [] }))
    .catch(() => (cache = FALLBACK))
    .finally(() => (pending = null)));
}
export function useSiteContact() {
  const [data, set] = useState<SiteContact>(cache || FALLBACK);
  useEffect(() => {
    let live = true;
    load().then((d) => live && set(d));
    return () => {
      live = false;
    };
  }, []);
  return data;
}
const fmt = (p: string) => (p.length === 10 ? "+91 " + p.slice(0, 5) + " " + p.slice(5) : p);

/** Modal opened by the footer's "Contact Our Team" button (event: avara:contact). */
export default function ContactPanel() {
  const dlg = useRef<HTMLDialogElement>(null);
  const data = useSiteContact();
  useEffect(() => {
    const open = () => {
      load(true).catch(() => {});
      dlg.current?.showModal();
    };
    addEventListener("avara:contact", open);
    return () => removeEventListener("avara:contact", open);
  }, []);
  const close = () => dlg.current?.close();
  const phones = [data.phone, data.phone2].filter(Boolean);
  return (
    <dialog
      ref={dlg}
      className="ctPanel"
      aria-labelledby="ctTitle"
      onClick={(e) => {
        if (e.target === dlg.current) close();
      }}
    >
      <div className="ctBox">
        <button className="ctClose" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
        <small>Contact our team</small>
        <h2 id="ctTitle">We are happy to help</h2>
        {data.demo && <p className="ctDemo">Sample details. The team will add the real numbers soon.</p>}
        <ul className="ctMain">
          {phones.map((p) => (
            <li key={p}>
              <a href={"tel:+91" + p}>
                <i>
                  <Phone size={17} />
                </i>
                <span>
                  <b>Call us</b>
                  {fmt(p)}
                </span>
              </a>
            </li>
          ))}
          {data.whatsapp && (
            <li>
              <a href={"https://wa.me/91" + data.whatsapp} target="_blank" rel="noreferrer">
                <i>
                  <MessageCircle size={17} />
                </i>
                <span>
                  <b>WhatsApp</b>
                  {fmt(data.whatsapp)}
                </span>
              </a>
            </li>
          )}
          {data.email && (
            <li>
              <a href={"mailto:" + data.email}>
                <i>
                  <Mail size={17} />
                </i>
                <span>
                  <b>Email</b>
                  {data.email}
                </span>
              </a>
            </li>
          )}
          {data.address && (
            <li>
              <div>
                <i>
                  <MapPin size={17} />
                </i>
                <span>
                  <b>Office</b>
                  {data.address}
                </span>
              </div>
            </li>
          )}
          {data.hours && (
            <li>
              <div>
                <i>
                  <Clock size={17} />
                </i>
                <span>
                  <b>Hours</b>
                  {data.hours}
                </span>
              </div>
            </li>
          )}
        </ul>
        {data.agents.length > 0 && (
          <>
            <h3>Your sales advisors</h3>
            <div className="ctAgents">
              {data.agents.map((a) => (
                <article key={a.name + a.phone}>
                  <div className="ctAv" aria-hidden="true">
                    {a.name
                      .split(" ")
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")}
                  </div>
                  <div>
                    <b>{a.name}</b>
                    {a.role && <small>{a.role}</small>}
                    <div className="ctAct">
                      {a.phone && <a href={"tel:+91" + a.phone}>Call {fmt(a.phone)}</a>}
                      {a.phone && <a href={"https://wa.me/91" + a.phone} target="_blank" rel="noreferrer">WhatsApp</a>}
                      {a.email && <a href={"mailto:" + a.email}>Email</a>}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        <Link className="ctForm" to="/contact" onClick={close}>
          Prefer to write to us? Send an enquiry →
        </Link>
      </div>
    </dialog>
  );
}
