import { createContext, useContext } from "react";
import type { Role, Stage, User } from "./api";

export type Lookups = {
  branches: { id: number; name: string; city?: string }[];
  teams: { id: number; name: string; branch_id: number | null }[];
  projects: {
    id: string;
    code: string;
    name: string;
    status: string;
    type?: string;
  }[];
};
export type Session = {
  user: User;
  perms: string[];
  roleLabel: string;
  stages: Stage[];
  team: {
    id: string;
    name: string;
    role: Role;
    team_id: number | null;
    branch_id: number | null;
  }[];
  lookups: Lookups;
  refreshLookups: () => Promise<void>;
};
export const SessionCtx = createContext<Session | null>(null);
export const useSession = () => useContext(SessionCtx)!;
export const hasPerm = (perms: string[], p: string) =>
  perms.includes("*") || perms.includes(p);
// `can("lead:create")` for conditional UI. The server enforces the same rules.
export function useCan() {
  const { perms } = useSession();
  return (...p: string[]) => p.some((x) => hasPerm(perms, x));
}
