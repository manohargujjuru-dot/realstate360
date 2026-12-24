import { useState } from "react";
import { Plus, Trash2, FileText } from "lucide-react";
import { del, get, patch, post, type Row } from "../api";
import {
  Badge,
  Drawer,
  Empty,
  ErrorBox,
  FormModal,
  PageHead,
  Spinner,
  useAsk,
  useLoad,
  useToast,
} from "../ui";
import { BuildingThumb } from "../art";
import { useCan, useSession } from "../session";
import { clean } from "../forms";

const TYPES = [
  "Residential plots",
  "Apartments",
  "Villas",
  "Commercial",
  "Mixed use",
];
export default function Projects() {
  const can = useCan();
  const toast = useToast();
  const { refreshLookups } = useSession();
  const { data, error, reload } = useLoad(() => get<Row[]>("/projects"), []);
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const fields = () => [
    {
      name: "code",
      label: "Project code",
      required: true,
    },
    { name: "name", label: "Project name", required: true },
    { name: "developer", label: "Developer" },
    {
      name: "type",
      label: "Type",
      kind: "select" as const,
      options: TYPES.map((v) => ({ value: v, label: v })),
    },
    {
      name: "status",
      label: "Status",
      kind: "select" as const,
      options: ["Planning", "Active", "Completed", "On hold", "Inactive"].map(
        (v) => ({ value: v, label: v }),
      ),
    },
    { name: "location", label: "Location" },
    { name: "address", label: "Address", span: 2 as const },
    {
      name: "land_area_sqft",
      label: "Land area (sq ft)",
      kind: "number" as const,
      min: 0,
    },
    {
      name: "total_units",
      label: "Total plots / units",
      kind: "number" as const,
      min: 0,
    },
    {
      name: "amenities",
      label: "Amenities",
      kind: "tags" as const,
      span: 2 as const,
      placeholder: "Clubhouse, Park, 24x7 security",
    },
    {
      name: "image",
      label: "Add a project image",
      kind: "file" as const,
      accept: "image/png,image/jpeg,image/webp",
    },
    {
      name: "description",
      label: "Description",
      kind: "textarea" as const,
      span: 2 as const,
    },
  ];
  return (
    <div>
      <PageHead
        title="Projects"
        count={data?.length}
        sub="Every development, with its inventory and documents"
      >
        {can("project:create") && (
          <button className="crmBtn" onClick={() => setEdit("new")}>
            <Plus size={14} /> Add project
          </button>
        )}
      </PageHead>
      {error && <ErrorBox message={error} retry={reload} />}
      {!data && !error && <Spinner />}
      {data && data.length === 0 && <Empty>No projects yet.</Empty>}
      <div className="crmCards">
        {(data || []).map((p) => (
          <article
            key={p.id}
            className="crmPCard"
            onClick={() => setOpen(p.id)}
          >
            {p.images?.[0] ? (
              <div
                className="crmThumb"
                style={{ background: `center/cover url(${p.images[0]})` }}
              />
            ) : (
              <BuildingThumb
                seed={p.code}
                kind={
                  p.type.includes("plot")
                    ? "plots"
                    : p.type.includes("Villa")
                      ? "villa"
                      : "tower"
                }
                label={p.code}
              />
            )}
            <div className="crmRow" style={{ justifyContent: "space-between" }}>
              <h4>{p.name}</h4>
              <Badge status={p.status} />
            </div>
            <div className="meta">
              <span>{p.location || "—"}</span>
              <span>{p.type}</span>
            </div>
            <div className="meta">
              <span>
                Plots {p.plots_available}/{p.plots}
              </span>
              <span>
                Units {p.units_available}/{p.units}
              </span>
              <span>{p.bookings} booked</span>
            </div>
          </article>
        ))}
      </div>
      {open && (
        <ProjectDrawer
          id={open}
          onClose={() => setOpen(null)}
          onEdit={(p) => setEdit(p)}
          onChanged={() => {
            reload();
            refreshLookups();
          }}
        />
      )}
      {edit && (
        <FormModal
          title={edit === "new" ? "Add project" : "Edit project"}
          wide
          fields={fields()}
          onClose={() => setEdit(null)}
          initial={
            edit === "new"
              ? { type: "Residential plots", status: "Active" }
              : {
                  ...edit,
                  amenities: edit.amenities || [],
                  land_area_sqft: edit.land_area_sqft ?? "",
                  total_units: edit.total_units ?? "",
                }
          }
          onSubmit={async (v) => {
            const { image, ...b } = v;
            const body: Row = clean(b);
            const imgs: string[] =
              edit === "new" ? [] : [...(edit.images || [])];
            if (image) imgs.push(image);
            body.images = imgs;
            if (edit === "new") await post("/projects", body);
            else {
              delete body.code;
              await patch("/projects/" + edit.id, {
                ...body,
                code: b.code === edit.code ? undefined : b.code,
              });
            }
            toast("Project saved");
            setEdit(null);
            reload();
            refreshLookups();
            if (open) setOpen(null);
          }}
        />
      )}
    </div>
  );
}

function ProjectDrawer({
  id,
  onClose,
  onEdit,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onEdit: (p: Row) => void;
  onChanged: () => void;
}) {
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const { data: p, reload } = useLoad(() => get<Row>("/projects/" + id), [id]);
  const [doc, setDoc] = useState(false);
  if (!p)
    return (
      <Drawer title="Project" onClose={onClose}>
        <Spinner />
      </Drawer>
    );
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      reload();
      onChanged();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <Drawer
      title={p.name}
      onClose={onClose}
      actions={
        can("project:update") && (
          <button className="crmBtn ghost small" onClick={() => onEdit(p)}>
            Edit
          </button>
        )
      }
    >
      <div className="crmRow" style={{ gap: 6, marginBottom: 8 }}>
        <Badge status={p.status} />
        <Badge>{p.code}</Badge>
        <Badge>{p.type}</Badge>
      </div>
      {p.images?.length > 0 && (
        <div
          className="crmRow"
          style={{ overflow: "auto", gap: 6, marginBottom: 8 }}
        >
          {p.images.map((u: string) => (
            <img
              key={u}
              src={u}
              alt=""
              style={{ height: 80, borderRadius: 6 }}
            />
          ))}
        </div>
      )}
      <dl className="crmFacts">
        <div>
          <dt>Developer</dt>
          <dd>{p.developer || "—"}</dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{p.location || "—"}</dd>
        </div>
        <div>
          <dt>Address</dt>
          <dd>{p.address || "—"}</dd>
        </div>
        <div>
          <dt>Land area</dt>
          <dd>
            {p.land_area_sqft
              ? Number(p.land_area_sqft).toLocaleString("en-IN") + " sq ft"
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Total units</dt>
          <dd>{p.total_units ?? "—"}</dd>
        </div>
      </dl>
      {p.description && (
        <p className="crmP" style={{ marginTop: 8 }}>
          {p.description}
        </p>
      )}
      {p.amenities?.length > 0 && (
        <div
          className="crmRow"
          style={{ flexWrap: "wrap", gap: 4, margin: "8px 0" }}
        >
          {p.amenities.map((a: string) => (
            <Badge key={a} color="#38bdf8">
              {a}
            </Badge>
          ))}
        </div>
      )}
      <h3
        style={{
          fontSize: 12,
          textTransform: "uppercase",
          color: "var(--gold)",
          margin: "12px 0 4px",
        }}
      >
        Documents{" "}
        {can("project:update") && (
          <button className="crmBtn small ghost" onClick={() => setDoc(true)}>
            Upload
          </button>
        )}
      </h3>
      {p.documents.length === 0 ? (
        <p className="muted">No documents.</p>
      ) : (
        p.documents.map((d: Row) => (
          <div
            key={d.id}
            className="crmRow"
            style={{ justifyContent: "space-between", padding: "3px 0" }}
          >
            <a href={d.url} target="_blank" rel="noopener">
              <FileText size={13} /> {d.name}
            </a>
            {can("project:update") && (
              <button
                className="crmGhost"
                aria-label="Delete document"
                onClick={() =>
                  act(
                    () => del(`/projects/${p.id}/documents/${d.id}`),
                    "Removed",
                  )
                }
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))
      )}
      {can("project:delete") && (
        <button
          className="crmBtn danger small"
          style={{ marginTop: 18 }}
          onClick={async () => {
            if (
              await ask({
                title: "Delete project?",
                body: "Only possible when it has no plots, units, bookings or leads.",
                danger: true,
                confirmLabel: "Delete",
              })
            )
              act(
                () => del("/projects/" + p.id).then(onClose),
                "Project deleted",
              );
          }}
        >
          Delete project
        </button>
      )}
      {doc && (
        <FormModal
          title="Upload document"
          onClose={() => setDoc(false)}
          fields={[
            {
              name: "name",
              label: "Name",
              required: true,
              placeholder: "e.g. Layout approval",
            },
            {
              name: "kind",
              label: "Kind",
              kind: "select",
              options: ["document", "brochure", "approval", "legal"].map(
                (v) => ({ value: v, label: v }),
              ),
            },
            {
              name: "url",
              label: "File",
              kind: "file",
              span: 2,
              required: true,
            },
          ]}
          onSubmit={async (v) => {
            await post(`/projects/${p.id}/documents`, clean(v));
            toast("Uploaded");
            setDoc(false);
            reload();
          }}
        />
      )}
    </Drawer>
  );
}
