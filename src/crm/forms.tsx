// Reusable dynamic dropdown loaders and form field sets.
import { get, inr, qs, type Row } from "./api";
import type { FieldDef, Opt } from "./ui";

export const leadLoader = async (q: string): Promise<Opt[]> =>
  (
    (await get<Row>("/leads" + qs({ limit: 20, search: q }))).items as Row[]
  ).map((l) => ({
    value: l.id,
    label: l.name,
    hint: [l.phone, l.stage].filter(Boolean).join(" · "),
  }));

// Plots and units from the catalogue, narrowed by project and availability.
export const itemLoader =
  (project?: string, status: string | "" = "available") =>
  async (q: string): Promise<Opt[]> =>
    (
      (
        await get<Row>(
          "/catalog" + qs({ limit: 30, search: q, project, status }),
        )
      ).items as Row[]
    ).map((c) => ({
      value: `${c.kind}:${c.id}`,
      label: `${c.title}`,
      hint: `${c.project} · ${Math.round(c.area_sqft)} sq ft${c.price ? " · " + inr(c.price) : ""}`,
    }));
export const splitItem = (v: Row) => {
  const out: Row = { ...v };
  const x = String(v.item || "");
  delete out.item;
  if (x.startsWith("plot:")) out.plot_id = x.slice(5);
  if (x.startsWith("unit:")) out.unit_id = x.slice(5);
  return out;
};
export const clean = (v: Row) =>
  Object.fromEntries(
    Object.entries(v).filter(([, x]) => x !== "" && x != null),
  );

export const projectField = (
  projects: { id: string; name: string }[],
  required = false,
): FieldDef => ({
  name: "project_id",
  label: "Project",
  kind: "select",
  options: projects.map((p) => ({ value: p.id, label: p.name })),
  resets: ["item"],
  required,
});
export const itemField = (
  status: string | "" = "available",
  required = false,
): FieldDef => ({
  name: "item",
  label: "Plot / unit",
  kind: "combo",
  required,
  placeholder: "Search plot or unit…",
  load: (q, v) => itemLoader(v.project_id || undefined, status)(q),
});
export const leadField = (required = true): FieldDef => ({
  name: "lead_id",
  label: "Customer",
  kind: "combo",
  required,
  load: leadLoader,
  placeholder: "Search customers…",
});
export const assigneeField = (
  team: { id: string; name: string; role: string }[],
  label = "Assigned to",
): FieldDef => ({
  name: "assigned_to",
  label,
  kind: "combo",
  options: team.map((t) => ({
    value: t.id,
    label: t.name,
    hint: t.role.replace(/_/g, " ").toLowerCase(),
  })),
  placeholder: "Default",
});
