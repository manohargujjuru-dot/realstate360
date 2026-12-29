// 360° tour management: tours, panoramas, navigation hotspots, preview.
import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { del, get, patch, post, put, type Row } from "../api";
import {
  Badge,
  DataTable,
  Drawer,
  FormModal,
  PageHead,
  Spinner,
  useAsk,
  useLoad,
  useToast,
} from "../ui";
import { useCan, useSession } from "../session";

export default function Tours() {
  const { lookups } = useSession();
  const can = useCan();
  const toast = useToast();
  const [sp] = useSearchParams();
  const pid = sp.get("project") || "";
  const { data, reload } = useLoad(
    () => get<Row[]>("/tours" + (pid ? "?project=" + pid : "")),
    [pid],
  );
  const buildings = useLoad(() => get<Row[]>("/buildings"), []);
  const [add, setAdd] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div>
      <PageHead
        title="360° tours"
        count={data?.length}
        sub="Panoramas linked by hotspots, assigned to a project or building"
      >
        {can("tour:manage") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> New tour
          </button>
        )}
      </PageHead>
      <DataTable
        loading={!data}
        rows={data || []}
        onRow={(t) => setOpen(t.id)}
        cols={[
          { key: "name", label: "Tour", render: (t: Row) => <b>{t.name}</b> },
          { key: "project", label: "Project" },
          {
            key: "building",
            label: "Building",
            mobile: false,
            render: (t: Row) => t.building || "—",
          },
          { key: "scenes", label: "Panoramas", right: true },
          {
            key: "active",
            label: "Status",
            render: (t: Row) => (
              <Badge color={t.active ? "#4ade80" : "#94a3b8"}>
                {t.active ? "Active" : "Inactive"}
              </Badge>
            ),
          },
        ]}
      />
      {add && (
        <FormModal
          title="New tour"
          onClose={() => setAdd(false)}
          fields={[
            { name: "name", label: "Tour name", required: true },
            {
              name: "project_id",
              label: "Project",
              kind: "select",
              required: true,
              options: lookups.projects.map((p) => ({
                value: p.id,
                label: p.name,
              })),
              resets: ["building_id"],
            },
            {
              name: "building_id",
              label: "Building (optional)",
              kind: "select",
              options: (v: Row) =>
                (buildings.data || [])
                  .filter((b) => b.project_id === v.project_id)
                  .map((b) => ({ value: b.id, label: b.name })),
            },
          ]}
          onSubmit={async (v) => {
            const r = await post(
              "/tours",
              Object.fromEntries(Object.entries(v).filter(([, x]) => x)),
            );
            toast("Tour created");
            setAdd(false);
            reload();
            setOpen(r.id);
          }}
        />
      )}
      {open && (
        <TourDrawer
          id={open}
          onClose={() => setOpen(null)}
          onChanged={reload}
        />
      )}
    </div>
  );
}

function TourDrawer({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const can = useCan();
  const toast = useToast();
  const ask = useAsk();
  const { data: t, reload } = useLoad(() => get<Row>("/tours/" + id), [id]);
  const [scene, setScene] = useState<string | null>(null);
  const [addScene, setAddScene] = useState(false);
  const [pending, setPending] = useState<number | null>(null); // yaw chosen by clicking the preview
  const pano = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const drag = useRef<{ x: number; o: number } | null>(null);
  if (!t)
    return (
      <Drawer title="Tour" onClose={onClose}>
        <Spinner />
      </Drawer>
    );
  const cur = t.scenes.find((s: Row) => s.id === (scene || t.scenes[0]?.id));
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      reload();
      onChanged();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  const reorder = (i: number, d: number) => {
    const ids = t.scenes.map((s: Row) => s.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    act(() => put(`/tours/${t.id}/order`, { scene_ids: ids }));
  };
  // x position (0..1 of the visible window) ↔ yaw (-180..180) across the repeated strip.
  const yawAt = (clientX: number) => {
    const r = pano.current!.getBoundingClientRect();
    const x = (clientX - r.left) / r.width;
    return Math.round(((((x + offset) % 1) + 1) % 1) * 360 - 180);
  };
  return (
    <Drawer
      title={t.name}
      onClose={onClose}
      actions={
        can("tour:manage") && (
          <button
            className={"crmBtn small" + (t.active ? " ghost" : "")}
            onClick={() =>
              act(
                () => patch("/tours/" + t.id, { active: !t.active }),
                t.active ? "Tour deactivated" : "Tour activated",
              )
            }
          >
            {t.active ? "Deactivate" : "Activate"}
          </button>
        )
      }
    >
      {cur ? (
        <>
          <div
            className="crmPano"
            ref={pano}
            style={{
              backgroundImage: `url(${cur.image_url})`,
              backgroundSize: "auto 100%",
              backgroundPosition: `${-offset * 100}% 0`,
            }}
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, o: offset };
              (e.target as Element).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current)
                setOffset(
                  drag.current.o -
                    (e.clientX - drag.current.x) /
                      (pano.current!.clientWidth * 2),
                );
            }}
            onPointerUp={(e) => {
              if (
                drag.current &&
                Math.abs(e.clientX - drag.current.x) < 4 &&
                can("tour:manage") &&
                t.scenes.length > 1
              )
                setPending(yawAt(e.clientX));
              drag.current = null;
            }}
          >
            {cur.hotspots.map((h: Row) => {
              const x = ((((h.yaw + 180) / 360 - offset) % 1) + 1) % 1;
              return (
                <button
                  key={h.id}
                  className="hs"
                  style={{ left: x * 100 + "%" }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setScene(h.target_scene_id)}
                >
                  ➜ {h.label || h.target_name}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <p className="crmP">No panoramas yet.</p>
      )}
      <h3
        style={{
          fontSize: 12,
          textTransform: "uppercase",
          color: "var(--gold)",
          margin: "10px 0 4px",
        }}
      >
        Panoramas{" "}
        {can("tour:manage") && (
          <button
            className="crmBtn small ghost"
            onClick={() => setAddScene(true)}
          >
            Add
          </button>
        )}
      </h3>
      {t.scenes.map((s: Row, i: number) => (
        <div
          key={s.id}
          className="crmRow"
          style={{
            justifyContent: "space-between",
            padding: "3px 0",
            borderBottom: "1px solid var(--line)",
          }}
        >
          <button
            className={"crmBtn small" + (cur?.id === s.id ? "" : " ghost")}
            onClick={() => setScene(s.id)}
          >
            {i + 1}. {s.name}
          </button>
          <span className="crmRow">
            <small className="muted">{s.hotspots.length} hotspots</small>
            {can("tour:manage") && (
              <>
                <button
                  className="crmGhost"
                  aria-label="Move up"
                  disabled={i === 0}
                  onClick={() => reorder(i, -1)}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  className="crmGhost"
                  aria-label="Move down"
                  disabled={i === t.scenes.length - 1}
                  onClick={() => reorder(i, 1)}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  className="crmGhost"
                  aria-label="Delete"
                  onClick={async () => {
                    if (
                      await ask({
                        title: "Delete panorama?",
                        body: "Its hotspots are removed too.",
                        danger: true,
                        confirmLabel: "Delete",
                      })
                    )
                      act(() => del("/tour-scenes/" + s.id), "Deleted");
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </>
            )}
          </span>
        </div>
      ))}
      {cur && cur.hotspots.length > 0 && (
        <>
          <h3
            style={{
              fontSize: 12,
              textTransform: "uppercase",
              color: "var(--gold)",
              margin: "10px 0 4px",
            }}
          >
            Hotspots in “{cur.name}”
          </h3>
          {cur.hotspots.map((h: Row) => (
            <div
              key={h.id}
              className="crmRow"
              style={{ justifyContent: "space-between" }}
            >
              <span>
                ➜ {h.target_name}{" "}
                <small className="muted">yaw {Math.round(h.yaw)}°</small>
              </span>
              {can("tour:manage") && (
                <button
                  className="crmGhost"
                  aria-label="Delete hotspot"
                  onClick={() => act(() => del("/tour-hotspots/" + h.id))}
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
        </>
      )}
      {can("tour:manage") && (
        <button
          className="crmBtn danger small"
          style={{ marginTop: 14 }}
          onClick={async () => {
            if (
              await ask({
                title: "Delete tour?",
                danger: true,
                confirmLabel: "Delete",
              })
            )
              act(() => del("/tours/" + t.id).then(onClose), "Tour deleted");
          }}
        >
          Delete tour
        </button>
      )}
      {addScene && (
        <FormModal
          title="Add panorama"
          onClose={() => setAddScene(false)}
          fields={[
            {
              name: "name",
              label: "Location name",
              required: true,
              placeholder: "e.g. Entrance lobby",
            },
            {
              name: "image_url",
              label: "360° image",
              kind: "file",
              accept: "image/png,image/jpeg,image/webp",
              required: true,
              span: 2,
            },
          ]}
          onSubmit={async (v) => {
            const r = await post(`/tours/${t.id}/scenes`, v);
            toast("Panorama added");
            setAddScene(false);
            setScene(r.id);
            reload();
            onChanged();
          }}
        />
      )}
      {pending != null && cur && (
        <FormModal
          title={`Add hotspot at ${pending}°`}
          onClose={() => setPending(null)}
          fields={[
            {
              name: "target_scene_id",
              label: "Leads to",
              kind: "select",
              required: true,
              options: t.scenes
                .filter((s: Row) => s.id !== cur.id)
                .map((s: Row) => ({ value: s.id, label: s.name })),
            },
            { name: "label", label: "Label (optional)" },
          ]}
          onSubmit={async (v) => {
            await post(`/tour-scenes/${cur.id}/hotspots`, {
              ...v,
              yaw: pending,
              label: v.label || undefined,
            });
            toast("Hotspot added");
            setPending(null);
            reload();
          }}
        />
      )}
    </Drawer>
  );
}
