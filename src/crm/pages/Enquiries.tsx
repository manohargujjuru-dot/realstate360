import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { ago, patch, post, type Row } from "../api";
import {
  Badge,
  DataTable,
  FilterBar,
  FormModal,
  PageHead,
  Pager,
  SelectBox,
  useDebounced,
  useList,
  useToast,
} from "../ui";
import { clean } from "../forms";
import { useCan, useSession } from "../session";

export default function Enquiries() {
  const { team, lookups } = useSession();
  const can = useCan();
  const nav = useNavigate();
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [add, setAdd] = useState(false);
  const q = useDebounced(search);
  const list = useList("/enquiries", { status, search: q });
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast(ok);
      list.reload();
    } catch (e) {
      toast((e as Error).message, true);
    }
  };
  return (
    <div>
      <PageHead
        title="Enquiries"
        count={list.total}
        sub="Website and contact-form submissions waiting to become leads"
      >
        {can("enquiry:update") && (
          <button className="crmBtn" onClick={() => setAdd(true)}>
            <Plus size={14} /> Add enquiry
          </button>
        )}
      </PageHead>
      <FilterBar
        search={search}
        onSearch={setSearch}
        placeholder="Name, phone or email"
      >
        <SelectBox
          label="All status"
          value={status}
          onChange={setStatus}
          options={["new", "assigned", "converted", "spam", "closed"]}
        />
      </FilterBar>
      <DataTable
        loading={list.loading}
        rows={list.items}
        cols={[
          {
            key: "name",
            label: "Customer",
            render: (e: Row) => (
              <>
                <b>{e.name}</b>
                <small>{e.phone || e.email}</small>
              </>
            ),
          },
          {
            key: "message",
            label: "Message",
            mobile: false,
            render: (e: Row) => (
              <span title={e.message}>{(e.message || "—").slice(0, 70)}</span>
            ),
          },
          {
            key: "project",
            label: "Project",
            mobile: false,
            render: (e: Row) => e.project || "—",
          },
          { key: "source", label: "Source", mobile: false },
          {
            key: "status",
            label: "Status",
            render: (e: Row) => <Badge status={e.status} />,
          },
          {
            key: "assignee",
            label: "Assigned",
            render: (e: Row) =>
              can("lead:assign") && !["converted"].includes(e.status) ? (
                <select
                  aria-label="Assign enquiry"
                  value={e.assigned_to || ""}
                  onChange={(ev) =>
                    act(
                      () =>
                        patch("/enquiries/" + e.id, {
                          assigned_to: ev.target.value || null,
                        }),
                      "Assigned",
                    )
                  }
                >
                  <option value="">Unassigned</option>
                  {team.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                e.assignee || "—"
              ),
          },
          {
            key: "created",
            label: "Received",
            render: (e: Row) => ago(e.created_at),
          },
          {
            key: "do",
            label: "",
            right: true,
            render: (e: Row) =>
              e.status === "converted" ? (
                <button
                  className="crmBtn ghost small"
                  onClick={() => nav("/crm/leads/" + e.lead_id)}
                >
                  View lead
                </button>
              ) : (
                <span className="crmRow" style={{ justifyContent: "flex-end" }}>
                  {can("enquiry:convert") && (
                    <button
                      className="crmBtn small"
                      onClick={async () => {
                        try {
                          const r = await post(`/enquiries/${e.id}/convert`);
                          toast(
                            r.existing
                              ? "Linked to the existing lead"
                              : "Converted to a lead",
                          );
                          nav("/crm/leads/" + r.lead_id);
                        } catch (x) {
                          toast((x as Error).message, true);
                        }
                      }}
                    >
                      Convert
                    </button>
                  )}
                  {can("enquiry:update") && e.status !== "spam" && (
                    <button
                      className="crmBtn ghost small"
                      onClick={() =>
                        act(
                          () => patch("/enquiries/" + e.id, { status: "spam" }),
                          "Marked as spam",
                        )
                      }
                    >
                      Spam
                    </button>
                  )}
                </span>
              ),
          },
        ]}
      />
      <Pager
        page={list.page}
        limit={list.limit}
        total={list.total}
        onPage={list.setPage}
      />
      {add && (
        <FormModal
          title="Add enquiry"
          onClose={() => setAdd(false)}
          initial={{ source: "phone" }}
          fields={[
            { name: "name", label: "Name", required: true, person: true },
            { name: "phone", label: "Phone", kind: "tel" },
            { name: "email", label: "Email", kind: "email" },
            {
              name: "project_id",
              label: "Project",
              kind: "select",
              options: lookups.projects.map((p) => ({
                value: p.id,
                label: p.name,
              })),
            },
            {
              name: "source",
              label: "Source",
              kind: "select",
              options: ["phone", "walk-in", "social", "broker", "website"].map(
                (v) => ({ value: v, label: v }),
              ),
            },
            { name: "message", label: "Message", kind: "textarea", span: 2 },
          ]}
          onSubmit={async (v) => {
            await post("/enquiries", clean(v));
            toast("Enquiry added");
            setAdd(false);
            list.reload();
          }}
        />
      )}
    </div>
  );
}
