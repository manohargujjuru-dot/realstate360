// Property catalogue over plots and units. Channel partners see only public,
// available inventory (the server removes everything else).
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { get, inr, type Row } from "../api";
import {
  Badge,
  Empty,
  FilterBar,
  Modal,
  PageHead,
  Pager,
  SelectBox,
  Spinner,
  useDebounced,
  useList,
  useLoad,
} from "../ui";
import { BuildingThumb } from "../art";
import { useCan, useSession } from "../session";

export default function Catalog() {
  const { lookups, user } = useSession();
  const can = useCan();
  const partner = user.role === "CHANNEL_PARTNER";
  const [sp] = useSearchParams();
  const [f, setF] = useState<Row>({
    project: sp.get("project") || "",
    kind: "",
    type: "",
    listing: "",
    bhk: "",
    status: "",
    location: "",
    minPrice: "",
    maxPrice: "",
    minArea: "",
    maxArea: "",
    search: "",
  });
  const [open, setOpen] = useState<Row | null>(null);
  const search = useDebounced(f.search),
    location = useDebounced(f.location),
    minPrice = useDebounced(f.minPrice),
    maxPrice = useDebounced(f.maxPrice),
    minArea = useDebounced(f.minArea),
    maxArea = useDebounced(f.maxArea);
  const list = useList(
    "/catalog",
    { ...f, search, location, minPrice, maxPrice, minArea, maxArea },
    24,
  );
  const set = (k: string) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const num = (k: string, ph: string) => (
    <input
      type="number"
      min={0}
      aria-label={ph}
      placeholder={ph}
      value={f[k]}
      onChange={(e) => set(k)(e.target.value)}
      style={{ width: 110 }}
    />
  );
  return (
    <div>
      <PageHead
        title="Property catalog"
        count={list.total}
        sub={
          partner
            ? "Available inventory you can refer customers to"
            : "All plots and units in one searchable list"
        }
      />
      <FilterBar
        search={f.search}
        onSearch={set("search")}
        placeholder="Plot / unit number"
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
          label="Kind"
          value={f.kind}
          onChange={set("kind")}
          options={[
            { value: "plot", label: "Plots" },
            { value: "unit", label: "Units" },
          ]}
        />
        <SelectBox
          label="Type"
          value={f.type}
          onChange={set("type")}
          options={["Residential plot", "Apartment", "Villa", "Commercial"]}
        />
        <SelectBox
          label="Sale / rent"
          value={f.listing}
          onChange={set("listing")}
          options={[
            { value: "sale", label: "For sale" },
            { value: "rent", label: "For rent" },
          ]}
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
        {can("catalog:read") && (
          <SelectBox
            label="Availability"
            value={f.status}
            onChange={set("status")}
            options={["available", "hold", "booked", "sold", "inactive"]}
          />
        )}
        <input
          placeholder="Location"
          aria-label="Location"
          value={f.location}
          onChange={(e) => set("location")(e.target.value)}
          style={{ width: 130 }}
        />
        {num("minPrice", "Min ₹")}
        {num("maxPrice", "Max ₹")}
        {num("minArea", "Min sq ft")}
        {num("maxArea", "Max sq ft")}
      </FilterBar>
      {!list.ready ? (
        <Spinner />
      ) : list.items.length === 0 ? (
        <Empty>No properties match these filters.</Empty>
      ) : (
        <div className="crmCards">
          {list.items.map((c) => (
            <article
              key={c.kind + c.id}
              className="crmPCard"
              onClick={() => setOpen(c)}
            >
              <BuildingThumb
                seed={c.project + c.title}
                kind={
                  c.kind === "plot"
                    ? "plots"
                    : c.property_type === "Villa"
                      ? "villa"
                      : "tower"
                }
                label={c.project}
              />
              <div
                className="crmRow"
                style={{ justifyContent: "space-between" }}
              >
                <h4>{c.title}</h4>
                {!partner && <Badge status={c.status} />}
              </div>
              <div className="meta">
                <span>
                  {c.property_type}
                  {c.bhk ? " · " + c.bhk + " BHK" : ""}
                </span>
                <span>{Math.round(c.area_sqft)} sq ft</span>
              </div>
              <div className="meta">
                <span>{c.location || ""}</span>
                <b style={{ color: "var(--gold)" }}>
                  {inr(c.price)}
                  {c.listing_type === "rent" ? "/mo" : ""}
                </b>
              </div>
            </article>
          ))}
        </div>
      )}
      <Pager
        page={list.page}
        limit={list.limit}
        total={list.total}
        onPage={list.setPage}
      />
      {open && (
        <Detail item={open} onClose={() => setOpen(null)} partner={partner} />
      )}
    </div>
  );
}
function Detail({
  item,
  onClose,
  partner,
}: {
  item: Row;
  onClose: () => void;
  partner: boolean;
}) {
  const { data } = useLoad(
    () => get<Row>(`/catalog/${item.kind}/${item.id}`),
    [item.id],
  );
  return (
    <Modal title={`${item.project} · ${item.title}`} onClose={onClose} wide>
      <BuildingThumb
        seed={item.project + item.title}
        kind={item.kind === "plot" ? "plots" : "tower"}
        label={item.project}
      />
      <dl className="crmFacts" style={{ margin: "10px 0" }}>
        <div>
          <dt>Type</dt>
          <dd>
            {item.property_type}
            {item.bhk ? ` · ${item.bhk} BHK` : ""}
          </dd>
        </div>
        <div>
          <dt>Area</dt>
          <dd>{Math.round(item.area_sqft)} sq ft</dd>
        </div>
        <div>
          <dt>Price</dt>
          <dd>
            {inr(item.price)}
            {item.listing_type === "rent" ? " / month" : ""}
          </dd>
        </div>
        {!partner && (
          <div>
            <dt>Status</dt>
            <dd>
              <Badge status={item.status} />
            </dd>
          </div>
        )}
        <div>
          <dt>Facing</dt>
          <dd>{item.facing || "—"}</dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{item.location || "—"}</dd>
        </div>
      </dl>
      {data?.project_info?.description && (
        <p className="crmP">{data.project_info.description}</p>
      )}
      {(data?.project_info?.amenities || item.amenities || []).length > 0 && (
        <div className="crmRow" style={{ flexWrap: "wrap", gap: 4 }}>
          {(data?.project_info?.amenities || item.amenities).map(
            (a: string) => (
              <Badge key={a} color="#38bdf8">
                {a}
              </Badge>
            ),
          )}
        </div>
      )}
      {(data?.tours?.length ?? 0) > 0 && data && (
        <p className="crmP" style={{ marginTop: 8 }}>
          {data.tours.length} virtual tour{data.tours.length > 1 ? "s" : ""}{" "}
          available for this project.{" "}
          <Link to="/tour/plots">Open the plot viewer</Link>
        </p>
      )}
    </Modal>
  );
}
