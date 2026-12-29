// Buildings and units (apartments, villas, commercial).
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import {
  STATUS_COLORS,
  del,
  get,
  inr,
  nice,
  patch,
  post,
  type Row,
} from "../api";
import {
  Badge,
  DataTable,
  Drawer,
  FilterBar,
  FormModal,
  PageHead,
  Pager,
  SelectBox,
  Spinner,
  Tabs,
  useAsk,
  useDebounced,
  useList,
  useLoad,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useCan, useSession } from "../session";

const STATUSES = ["available", "hold", "booked", "sold", "inactive"];
export default function Units() {
  const { lookups } = useSession();
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const [sp] = useSearchParams();
  const [tab, setTab] = useState(
    sp.get("tab") === "buildings" ? "buildings" : "units",
  );
  const [f, setF] = useState<Row>({
    project: sp.get("project") || "",
    building: "",
    type: sp.get("type") || "",
    bhk: "",
    status: "",
    search: "",
  });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<"" | "unit" | "building">("");
  const [edit, setEdit] = useState<Row | null>(null);
  const [open, setOpen] = useState<Row | null>(null);
  const search = useDebounced(f.search);
  const units = useList("/units", { ...f, search });
  const blds = useLoad(() => get<Row[]>("/buildings"), []);
  const set = (k: string) => (v: string) =>
    setF((s) => ({
      ...s,
      [k]: v,
      ...(k === "project" ? { building: "" } : {}),
    }));
  const projBlds = (blds.data || []).filter(
    (b) => !f.project || b.project_id === f.project,
  );
  const bldOpts = (pid: string) =>
    (blds.data || [])
      .filter((b) => b.project_id === pid)
      .map((b) => ({ value: b.id, label: b.name }));
  const unitFields = (pid?: string) => [
    {
      name: "project_id",
      label: "Project",
      kind: "select" as const,
      required: true,
      options: lookups.projects.map((p) => ({ value: p.id, label: p.name })),
      resets: ["building_id"],
    },
    {
      name: "building_id",
      label: "Tower / building",
      kind: "select" as const,
      options: (v: Row) => bldOpts(v.project_id || pid || ""),
    },
    { name: "unit_no", label: "Unit number", required: true },
    { name: "floor", label: "Floor", kind: "number" as const },
    {
      name: "property_type",
      label: "Property type",
      kind: "select" as const,
      options: ["Apartment", "Villa", "Commercial"].map((v) => ({
        value: v,
        label: v,
      })),
    },
    {
      name: "listing_type",
      label: "Listing",
      kind: "select" as const,
      options: [
        { value: "sale", label: "For sale" },
        { value: "rent", label: "For rent" },
      ],
    },
    {
      name: "bhk",
      label: "BHK",
      kind: "select" as const,
      options: [1, 2, 3, 4, 5].map((v) => ({
        value: String(v),
        label: v + " BHK",
      })),
      show: (v: Row) => v.property_type !== "Commercial",
    },
    {
      name: "area_sqft",
      label: "Area (sq ft)",
      kind: "number" as const,
      required: true,
      min: 1,
    },
    { name: "price", label: "Price (₹)", kind: "number" as const, min: 0 },
    {
      name: "facing",
      label: "Facing",
      kind: "select" as const,
      options: ["North", "South", "East", "West"].map((v) => ({
        value: v,
        label: v,
      })),
    },
    {
      name: "floor_plan",
      label: "Floor plan",
      kind: "file" as const,
      accept: "image/png,image/jpeg,image/webp",
    },
    {
      name: "amenities",
      label: "Amenities",
      kind: "tags" as const,
      span: 2 as const,
    },
  ];
  const body = (v: Row) => {
    const b: Row = clean(v);
    if (b.bhk != null) b.bhk = Number(b.bhk);
    return b;
  };
  return (
    <div>
      <PageHead
        title="Buildings & units"
        count={tab === "units" ? units.total : blds.data?.length}
        sub="Apartments, villas and commercial inventory"
      >
        {can("unit:create") && (
          <button className="crmBtn ghost" onClick={() => setModal("building")}>
            <Plus size={14} /> Building
          </button>
        )}
        {can("unit:create") && (
          <button className="crmBtn" onClick={() => setModal("unit")}>
            <Plus size={14} /> Unit
          </button>
        )}
      </PageHead>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "units", label: "Units" },
          { id: "buildings", label: "Buildings" },
        ]}
      />
      {tab === "units" ? (
        <>
          <FilterBar
            search={f.search}
            onSearch={set("search")}
            placeholder="Unit number"
          >
            <SelectBox
              label="Project"
              value={f.project}
              onChange={set("project")}
              options={lookups.projects.map((p) => ({
                value: p.id,
                label: p.name,
              }))}
            />
            <SelectBox
              label="Building"
              value={f.building}
              onChange={set("building")}
              options={projBlds.map((b) => ({ value: b.id, label: b.name }))}
            />
            <SelectBox
              label="Type"
              value={f.type}
              onChange={set("type")}
              options={["Apartment", "Villa", "Commercial"]}
            />
            <SelectBox
              label="BHK"
              value={f.bhk}
              onChange={set("bhk")}
              options={[1, 2, 3, 4, 5].map((n) => ({
                value: String(n),
                label: n + " BHK",
              }))}
            />
            <SelectBox
              label="Status"
              value={f.status}
              onChange={set("status")}
              options={STATUSES}
            />
            {sel.size > 0 && can("unit:status") && (
              <select
                aria-label="Bulk status"
                defaultValue=""
                style={{ marginLeft: "auto" }}
                onChange={async (e) => {
                  const s = e.target.value;
                  if (!s) return;
                  e.target.value = "";
                  try {
                    const r = await post("/units/status", {
                      ids: [...sel],
                      status: s,
                    });
                    toast(
                      `${r.changed} updated${r.skipped.length ? `, ${r.skipped.length} skipped` : ""}`,
                    );
                    setSel(new Set());
                    units.reload();
                  } catch (x) {
                    toast((x as Error).message, true);
                  }
                }}
              >
                <option value="">{sel.size} selected · set status…</option>
                <option value="available">Available</option>
                <option value="hold">Hold</option>
                <option value="inactive">Inactive</option>
              </select>
            )}
          </FilterBar>
          <DataTable
            loading={units.loading}
            rows={units.items}
            onRow={setOpen}
            selected={sel}
            onSelect={can("unit:status") ? setSel : undefined}
            cols={[
              {
                key: "no",
                label: "Unit",
                render: (u: Row) => (
                  <>
                    <b>{u.unit_no}</b>
                    <small>{u.project}</small>
                  </>
                ),
              },
              {
                key: "b",
                label: "Building",
                mobile: false,
                render: (u: Row) =>
                  u.building
                    ? `${u.building}${u.floor != null ? " · F" + u.floor : ""}`
                    : "—",
              },
              {
                key: "t",
                label: "Type",
                mobile: false,
                render: (u: Row) =>
                  `${u.property_type}${u.bhk ? " · " + u.bhk + " BHK" : ""}`,
              },
              {
                key: "a",
                label: "Area",
                right: true,
                render: (u: Row) => Math.round(u.area_sqft) + " sq ft",
              },
              {
                key: "f",
                label: "Facing",
                mobile: false,
                render: (u: Row) => u.facing || "—",
              },
              {
                key: "p",
                label: "Price",
                right: true,
                render: (u: Row) =>
                  inr(u.price) + (u.listing_type === "rent" ? "/mo" : ""),
              },
              {
                key: "s",
                label: "Status",
                render: (u: Row) => <Badge status={u.status} />,
              },
              {
                key: "c",
                label: "Customer",
                mobile: false,
                render: (u: Row) => u.customer || "—",
              },
            ]}
          />
          <Pager
            page={units.page}
            limit={units.limit}
            total={units.total}
            onPage={units.setPage}
          />
        </>
      ) : !blds.data ? (
        <Spinner />
      ) : (
        <DataTable
          rows={blds.data}
          cols={[
            {
              key: "name",
              label: "Building",
              render: (b: Row) => <b>{b.name}</b>,
            },
            { key: "project", label: "Project" },
            { key: "type", label: "Type" },
            {
              key: "floors",
              label: "Floors",
              right: true,
              render: (b: Row) => b.floors ?? "—",
            },
            { key: "units", label: "Units", right: true },
            {
              key: "active",
              label: "Status",
              render: (b: Row) => (
                <Badge
                  color={
                    b.active ? STATUS_COLORS.active : STATUS_COLORS.inactive
                  }
                >
                  {b.active ? "Active" : "Inactive"}
                </Badge>
              ),
            },
            {
              key: "do",
              label: "",
              right: true,
              render: (b: Row) =>
                can("unit:update") && (
                  <span
                    className="crmRow"
                    style={{ justifyContent: "flex-end" }}
                  >
                    <button
                      className="crmBtn ghost small"
                      onClick={() =>
                        patch("/buildings/" + b.id, { active: !b.active })
                          .then(blds.reload)
                          .catch((e) => toast(e.message, true))
                      }
                    >
                      {b.active ? "Deactivate" : "Activate"}
                    </button>
                    {can("unit:delete") && (
                      <button
                        className="crmBtn ghost small"
                        onClick={async () => {
                          if (
                            await ask({
                              title: "Delete building?",
                              body: "Only possible when it has no units.",
                              danger: true,
                              confirmLabel: "Delete",
                            })
                          )
                            del("/buildings/" + b.id)
                              .then(() => {
                                toast("Deleted");
                                blds.reload();
                              })
                              .catch((e) => toast(e.message, true));
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </span>
                ),
            },
          ]}
        />
      )}
      {open && (
        <Drawer
          title={`Unit ${open.unit_no}`}
          onClose={() => setOpen(null)}
          actions={
            can("unit:update") &&
            !["booked", "sold"].includes(open.status) && (
              <button
                className="crmBtn ghost small"
                onClick={() => (setEdit(open), setOpen(null))}
              >
                Edit
              </button>
            )
          }
        >
          <div className="crmRow" style={{ gap: 6, marginBottom: 8 }}>
            <Badge status={open.status} />
            <Badge>{open.project}</Badge>
            {open.building && <Badge>{open.building}</Badge>}
          </div>
          <dl className="crmFacts">
            <div>
              <dt>Type</dt>
              <dd>
                {open.property_type} {open.bhk ? `· ${open.bhk} BHK` : ""}
              </dd>
            </div>
            <div>
              <dt>Area</dt>
              <dd>{Math.round(open.area_sqft)} sq ft</dd>
            </div>
            <div>
              <dt>Price</dt>
              <dd>{inr(open.price)}</dd>
            </div>
            <div>
              <dt>Floor</dt>
              <dd>{open.floor ?? "—"}</dd>
            </div>
            <div>
              <dt>Facing</dt>
              <dd>{open.facing || "—"}</dd>
            </div>
            <div>
              <dt>Listing</dt>
              <dd>{open.listing_type}</dd>
            </div>
          </dl>
          {open.floor_plan && (
            <img
              src={open.floor_plan}
              alt="Floor plan"
              style={{ width: "100%", marginTop: 8, borderRadius: 6 }}
            />
          )}
          {open.amenities?.length > 0 && (
            <div
              className="crmRow"
              style={{ flexWrap: "wrap", gap: 4, margin: "8px 0" }}
            >
              {open.amenities.map((a: string) => (
                <Badge key={a} color="#38bdf8">
                  {a}
                </Badge>
              ))}
            </div>
          )}
          {can("unit:status") && !["booked", "sold"].includes(open.status) && (
            <div className="crmRow" style={{ marginTop: 10 }}>
              {STATUSES.filter(
                (s) => s !== open.status && !["booked", "sold"].includes(s),
              ).map((s) => (
                <button
                  key={s}
                  className="crmBtn ghost small"
                  onClick={() =>
                    post("/units/status", { ids: [open.id], status: s })
                      .then(() => {
                        toast("Status updated");
                        setOpen(null);
                        units.reload();
                      })
                      .catch((e) => toast(e.message, true))
                  }
                >
                  Mark {nice(s)}
                </button>
              ))}
            </div>
          )}
        </Drawer>
      )}
      {(modal === "unit" || edit) && (
        <FormModal
          title={edit ? `Edit unit ${edit.unit_no}` : "Add unit"}
          wide
          fields={unitFields(edit?.project_id)}
          onClose={() => (setModal(""), setEdit(null))}
          initial={
            edit
              ? {
                  ...edit,
                  building_id: edit.building_id || "",
                  bhk: edit.bhk ? String(edit.bhk) : "",
                  price: edit.price ?? "",
                  floor: edit.floor ?? "",
                }
              : {
                  property_type: "Apartment",
                  listing_type: "sale",
                  project_id: f.project || "",
                }
          }
          onSubmit={async (v) => {
            const b = body(v);
            if (edit) {
              delete b.project_id;
              for (const k of [
                "building_id",
                "floor",
                "price",
                "bhk",
                "facing",
                "floor_plan",
              ])
                if (v[k] === "") b[k] = null;
              await patch("/units/" + edit.id, b);
            } else await post("/units", b);
            toast("Unit saved");
            setModal("");
            setEdit(null);
            units.reload();
            blds.reload();
          }}
        />
      )}
      {modal === "building" && (
        <FormModal
          title="Add building"
          onClose={() => setModal("")}
          initial={{ type: "Apartment", project_id: f.project || "" }}
          fields={[
            {
              name: "project_id",
              label: "Project",
              kind: "select",
              required: true,
              options: lookups.projects.map((p) => ({
                value: p.id,
                label: p.name,
              })),
            },
            { name: "name", label: "Tower / building name", required: true },
            {
              name: "type",
              label: "Type",
              kind: "select",
              options: ["Apartment", "Villa", "Commercial"].map((v) => ({
                value: v,
                label: v,
              })),
            },
            { name: "floors", label: "Floors", kind: "number", min: 1 },
          ]}
          onSubmit={async (v) => {
            await post("/buildings", clean(v));
            toast("Building added");
            setModal("");
            blds.reload();
          }}
        />
      )}
    </div>
  );
}
