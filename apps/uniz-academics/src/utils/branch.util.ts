import { normalizeBranchCode } from "@uniz/shared";

/** One key per engineering branch, however a profile or sheet spells it. */
export const BRANCH_KEYS = [
  "CSE",
  "ECE",
  "EEE",
  "MECH",
  "CIVIL",
  "CHEM",
  "MME",
  "AIML",
] as const;

export type BranchKey = (typeof BRANCH_KEYS)[number];

const ALIASES: Record<string, BranchKey> = {
  CE: "CIVIL",
  ME: "MECH",
  MEC: "MECH",
  MECHANICAL: "MECH",
  MET: "MME",
};

export function branchKey(value: unknown): string {
  const named = normalizeBranchCode(String(value ?? "").replace(/"/g, ""));
  const compact = named.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return ALIASES[compact] || compact;
}

export function isBranchKey(value: string): value is BranchKey {
  return (BRANCH_KEYS as readonly string[]).includes(value);
}

export function sameBranch(a: unknown, b: unknown): boolean {
  const key = branchKey(a);
  return key !== "" && key === branchKey(b);
}

/** Every spelling a student profile may carry for this branch. */
export function profileBranchSpellings(key: string): string[] {
  if (key === "AIML") return ["AI/ML", "AIML"];
  if (key === "CIVIL") return ["CIVIL", "CE"];
  if (key === "MECH") return ["MECH", "ME"];
  return [key];
}
