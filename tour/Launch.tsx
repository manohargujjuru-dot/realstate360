import { Link, useLocation } from "react-router-dom";
import { Box, Images, Map } from "lucide-react";
import { base } from "./data";
export function Launch({
  project = "horizon",
  mode,
  plotPath,
  className = "",
}: {
  project?: string;
  mode?: "virtual" | "photo" | "plot";
  plotPath?: string;
  className?: string;
}) {
  const loc = useLocation();
  const land = project === "plots";
  const isPhoto = mode === "photo";
  if (!land && project !== "horizon" && project !== "indohouse") return null;
  const target = land
    ? plotPath || "/tour/plots"
    : isPhoto
      ? "/tour/" + project + (project === "horizon" ? "/photos" : "")
      : project === "indohouse"
        ? "/tour/sunset-community"
        : base;
  const label = land ? "Plot view" : isPhoto ? "Photo tour" : "Virtual tour";
  return (
    <Link
      className={"tourLaunch " + className}
      aria-label={label}
      title={label}
      to={target}
      state={{
        origin: loc.pathname + loc.search,
        previous: loc.state?.listing,
      }}
      onClick={(e) => {
        if (!e.ctrlKey && !e.metaKey) sessionScroll(loc.pathname + loc.search);
      }}
    >
      {land ? (
        <Map size={17} />
      ) : isPhoto ? (
        <Images size={17} />
      ) : (
        <Box size={18} />
      )}
      <span className="tourLabel">{label}</span>
    </Link>
  );
}
export function sessionScroll(key: string) {
  try {
    sessionStorage.setItem("avara-return:" + key, String(window.scrollY));
  } catch {}
}
