// Collapsible navigation tree. Projects expand into their own sections, so each
// development (plots, apartments, villas, commercial) has its own submenu.
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BarChart3,
  Building2,
  CalendarCheck,
  CheckSquare,
  ChevronDown,
  FileText,
  Handshake,
  Home,
  Inbox,
  KanbanSquare,
  Layers,
  LayoutGrid,
  Map as MapIcon,
  MapPinned,
  Phone,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  UserCog,
  Video,
  Wallet,
  Wrench,
  Settings as Cog,
  Building,
} from "lucide-react";
import { hasPerm, type Session } from "./session";
import { AnimatePresence, EASE, SPRING, m } from "./motion";

type Item = {
  label: string;
  to?: string;
  icon?: React.ReactNode;
  show?: boolean;
  kids?: Item[];
  key?: string;
};
const I = 15;

function projectKids(
  p: Session["lookups"]["projects"][number],
  has: (x: string) => boolean,
): Item[] {
  const t = (p.type || "").toLowerCase();
  const q = (path: string, extra = "") =>
    `/crm/${path}?project=${p.id}${extra}`;
  const plots = t.includes("plot") || t.includes("mixed") || !t;
  const apts =
    t.includes("apart") || t.includes("mixed") || t.includes("commercial");
  const villas = t.includes("villa") || t.includes("mixed");
  return [
    {
      label: "Overview",
      to: `/crm/projects/${p.id}`,
      icon: <Home size={I} />,
      show: has("project:read"),
    },
    {
      label: "Master plan",
      to: q("masterplan"),
      icon: <MapPinned size={I} />,
      show: plots && has("plot:read"),
    },
    {
      label: "Plots",
      to: q("plots"),
      icon: <LayoutGrid size={I} />,
      show: plots && has("plot:read"),
    },
    {
      label: "Buildings & apartments",
      to: q("units", "&tab=buildings"),
      icon: <Building size={I} />,
      show: apts && has("unit:read"),
    },
    {
      label: t.includes("commercial") ? "Commercial units" : "Apartments",
      to: q(
        "units",
        "&type=" +
          (t.includes("commercial") && !t.includes("apart")
            ? "Commercial"
            : "Apartment"),
      ),
      icon: <Layers size={I} />,
      show: apts && has("unit:read"),
    },
    {
      label: "Villas",
      to: q("units", "&type=Villa"),
      icon: <Home size={I} />,
      show: villas && has("unit:read"),
    },
    {
      label: "360° tours",
      to: q("tours"),
      icon: <Video size={I} />,
      show: has("tour:read"),
    },
    {
      label: "Bookings",
      to: q("bookings"),
      icon: <ShoppingBag size={I} />,
      show: has("booking:read"),
    },
  ].map((x) => ({ ...x, key: p.id + x.label }));
}

export function buildTree(s: Session): Item[] {
  const has = (p: string) => hasPerm(s.perms, p);
  // Admin (team, settings) is for the main Super Admin / Owner only.
  const owner = s.user.role === "SUPER_ADMIN";
  if (s.user.role === "CHANNEL_PARTNER")
    return [
      {
        label: "My dashboard",
        to: "/crm",
        icon: <BarChart3 size={I} />,
        show: true,
      },
      {
        label: "Available inventory",
        to: "/crm/catalog",
        icon: <Store size={I} />,
        show: true,
      },
    ];
  return [
    {
      label: "Dashboard",
      to: "/crm",
      icon: <BarChart3 size={I} />,
      show: has("dashboard:read"),
    },
    {
      label: "Sales",
      icon: <Users size={I} />,
      key: "sales",
      show: true,
      kids: [
        {
          label: "Leads",
          to: "/crm/leads",
          icon: <Users size={I} />,
          show: has("lead:read"),
        },
        {
          label: "Enquiries",
          to: "/crm/enquiries",
          icon: <Inbox size={I} />,
          show: has("enquiry:read"),
        },
        {
          label: "Calls",
          to: "/crm/calls",
          icon: <Phone size={I} />,
          show: has("call:read"),
        },
        {
          label: "Follow-ups",
          to: "/crm/followups",
          icon: <CheckSquare size={I} />,
          show: has("followup:read"),
        },
        {
          label: "Site visits",
          to: "/crm/visits",
          icon: <CalendarCheck size={I} />,
          show: has("visit:read"),
        },
        {
          label: "Deal pipeline",
          to: "/crm/pipeline",
          icon: <KanbanSquare size={I} />,
          show: has("deal:read"),
        },
        {
          label: "Matching",
          to: "/crm/matching",
          icon: <Sparkles size={I} />,
          show: has("match:read"),
        },
      ],
    },
    {
      label: "Projects",
      icon: <Building2 size={I} />,
      key: "projects",
      show: has("project:read") || has("catalog:read"),
      kids: [
        {
          label: "All projects",
          to: "/crm/projects",
          icon: <Building2 size={I} />,
          show: has("project:read"),
        },
        ...s.lookups.projects.map((p) => ({
          label: p.name,
          key: "p" + p.id,
          icon: <Building size={I} />,
          show: true,
          kids: projectKids(p, has),
        })),
        {
          label: "Catalog",
          to: "/crm/catalog",
          icon: <Store size={I} />,
          show: has("catalog:read"),
        },
      ],
    },
    {
      label: "Finance",
      icon: <Wallet size={I} />,
      key: "fin",
      show: true,
      kids: [
        {
          label: "Bookings",
          to: "/crm/bookings",
          icon: <ShoppingBag size={I} />,
          show: has("booking:read"),
        },
        {
          label: "Invoices & payments",
          to: "/crm/payments",
          icon: <Wallet size={I} />,
          show: has("invoice:read"),
        },
      ],
    },
    {
      label: "Channel partners",
      to: "/crm/partners",
      icon: <Handshake size={I} />,
      show: has("partner:read"),
    },
    {
      label: "Reports",
      to: "/crm/reports",
      icon: <FileText size={I} />,
      show: has("report:read"),
    },
    {
      label: "Admin",
      icon: <UserCog size={I} />,
      key: "admin",
      show: owner,
      kids: [
        {
          label: "Team",
          to: "/crm/team",
          icon: <UserCog size={I} />,
          show: owner,
        },
        {
          label: "Settings",
          to: "/crm/settings",
          icon: <Cog size={I} />,
          show: owner,
        },
      ],
    },
    {
      label: "Website",
      icon: <MapIcon size={I} />,
      key: "site",
      show: true,
      kids: [
        {
          label: "Plot viewer",
          to: "/tour/plots",
          icon: <Wrench size={I} />,
          show: true,
        },
      ],
    },
  ];
}

const COLORS: Record<string, string> = {
  Dashboard: "#efd19c",
  Sales: "#9bbfe3",
  Projects: "#e3c48d",
  Finance: "#efd19c",
  "Channel partners": "#d8a98a",
  Reports: "#9bbfe3",
  Admin: "#e3c48d",
  Website: "#9bbfe3",
};
const KEY2 = "avara.crm.nav2";
const readOpen = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEY2) || "{}");
  } catch {
    return {};
  }
};

// One branch open per level: opening a group closes its siblings.
export default function Sidebar({
  session,
  onNavigate,
  collapsed,
  onExpand,
}: {
  session: Session;
  onNavigate: () => void;
  collapsed?: boolean;
  onExpand?: () => void;
}) {
  const loc = useLocation();
  const here = loc.pathname + loc.search;
  const [open, setOpen] = useState<Record<string, string>>(readOpen);
  const tree = buildTree(session);
  const active = (to?: string) =>
    !!to &&
    (to.includes("?")
      ? here === to || here.startsWith(to + "&")
      : to === "/crm" || to === "/crm/projects"
        ? loc.pathname === to
        : loc.pathname === to ||
          (loc.pathname.startsWith(to + "/") && !loc.search));
  const contains = (n: Item): boolean =>
    active(n.to) || !!n.kids?.some(contains);
  const set = (parent: string, child: string) =>
    setOpen((o) => {
      const n = { ...o, [parent]: child };
      try {
        localStorage.setItem(KEY2, JSON.stringify(n));
      } catch {
        /* ignore */
      }
      return n;
    });
  // Open the branch that holds the current page (and close the others).
  useEffect(() => {
    const walk = (nodes: Item[], parent: string) =>
      nodes.forEach((n) => {
        if (n.kids) {
          const k = n.key || n.label;
          if (contains(n) && open[parent] !== k) set(parent, k);
          walk(n.kids, k);
        }
      });
    walk(tree, "root");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here]);
  const render = (nodes: Item[], depth = 0, parent = "root"): React.ReactNode =>
    nodes
      .filter(
        (n) =>
          n.show !== false && (!n.kids || n.kids.some((k) => k.show !== false)),
      )
      .map((n) => {
        const color = depth === 0 ? COLORS[n.label] : undefined;
        const icon =
          depth === 0 || n.kids ? (
            <i className="ico" style={color ? { color } : undefined}>
              {n.icon}
            </i>
          ) : (
            <i className="dot" />
          );
        if (!n.kids)
          return (
            <Link
              key={n.key || n.label + n.to}
              to={n.to!}
              className={
                "crmNavItem d" + depth + (active(n.to) ? " active" : "")
              }
              onClick={onNavigate}
              title={n.label}
            >
              {active(n.to) && (
                <m.i
                  layoutId="crmNavPill"
                  className="navPill"
                  aria-hidden="true"
                  transition={SPRING}
                />
              )}
              {icon}
              <span>{n.label}</span>
            </Link>
          );
        const k = n.key || n.label,
          isOpen = open[parent] === k;
        return (
          <div key={k} className={"crmNavBranch d" + depth}>
            <button
              className={"crmNavItem d" + depth + (contains(n) ? " has" : "")}
              aria-expanded={isOpen}
              title={n.label}
              onClick={() => {
                if (collapsed) onExpand?.();
                set(parent, collapsed ? k : isOpen ? "" : k);
              }}
            >
              {icon}
              <span>{n.label}</span>
              <ChevronDown
                size={16}
                className={"chev" + (isOpen ? " open" : "")}
              />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <m.div
                  className="crmNavKids"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.24, ease: EASE }}
                  style={{ overflow: "hidden" }}
                >
                  {render(n.kids, depth + 1, k)}
                </m.div>
              )}
            </AnimatePresence>
          </div>
        );
      });
  return (
    <nav className="crmNavList" aria-label="Main">
      {render(tree)}
    </nav>
  );
}
