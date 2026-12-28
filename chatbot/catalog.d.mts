export type ProjectKey = "meadows" | "horizon" | "indohouse";
export const catalogue: Record<
  ProjectKey,
  {
    name: string;
    type: string;
    page: string;
    tour: string;
    image: string;
    backup: string;
  }
>;
export function projectKey(name?: string): ProjectKey | undefined;
export function destination(to: unknown): string;
export function imagePath(value: unknown): string;
export const projectOptions: {
  label: string;
  query: string;
  subtitle: string;
  image: string;
  project: ProjectKey;
}[];
type GuideItem = { label: string; query: string };
export function pageGuide(route?: string): {
  title: string;
  items: GuideItem[];
  welcome: GuideItem[];
  context: Record<string, unknown>;
};
