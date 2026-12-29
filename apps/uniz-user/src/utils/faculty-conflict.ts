/** Says which unique value clashed when a faculty profile cannot be saved. */
export function facultyConflictMessage(error: unknown): string {
  // Prisma gives the column list, or the index name for a hand-written index.
  const target = String((error as { meta?: { target?: unknown } })?.meta?.target ?? "");
  if (target.includes("email")) return "This email is already used by another faculty profile.";
  if (target.includes("username")) return "A faculty profile with this username already exists.";
  return "This faculty profile already exists.";
}
