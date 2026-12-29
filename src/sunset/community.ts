import { apartment, type Flat } from "./data";
export const communityPath = "/tour/sunset-community";
export const duplexIds = [2, 4, 6, 8] as const;
export const community = Array.from({ length: 10 }, (_, i) => {
  const id = i + 1,
    pos = (i % 4) + 1;
  const template = apartment("B", 1, pos);
  const code = `House ${String(id).padStart(2, "0")}`;
  const twoStorey = (duplexIds as readonly number[]).includes(id);
  const flat: Flat = {
    ...template,
    ...(twoStorey
      ? { duplex: "ground" as const, beds: 1, area: "1,163", pos: 1 }
      : {}),
    home: apartment("B", 1, 2).home,
    code,
    summary: code,
    path: `${communityPath}/${id}`,
    facing: i < 5 ? "South" : "North",
  };
  const upperTemplate = apartment("B", 2, pos === 2 ? 1 : 3);
  const upper: Flat = {
    ...upperTemplate,
    duplex: "upper",
    beds: 2,
    area: "1,163",
    pos: 1,
    home: flat.home,
    code,
    summary: code + " · First floor",
    path: flat.path,
    facing: flat.facing,
  };
  const floors = [
    {
      label: "Ground floor",
      flat,
      realistic: `${import.meta.env.BASE_URL}sunset-plan-${twoStorey ? 2 : flat.beds}bhk.webp`,
    },
    ...(twoStorey
      ? [
          {
            label: "First floor",
            flat: upper,
            realistic: `${import.meta.env.BASE_URL}sunset-plan-2bhk.webp`,
          },
        ]
      : []),
  ];
  const asset = "sunset-villa-" + String(id).padStart(2, "0") + ".webp";
  const entrance = import.meta.env.BASE_URL + asset;
  return {
    id,
    entrance,
    flat,
    twoStorey,
    floors,
    realistic: `${import.meta.env.BASE_URL}sunset-plan-${twoStorey ? 2 : flat.beds}bhk.webp`,
    x: 48 + (i % 5) * 181,
    y: i < 5 ? 55 : 365,
    plot: `Plot ${String(id).padStart(2, "0")}`,
    assetStatus: "Shared concept geometry — placeholder",
  };
});
