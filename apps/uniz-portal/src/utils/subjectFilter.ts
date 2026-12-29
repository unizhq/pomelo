type CatalogSubject = {
  code: string;
  semester?: string | null;
  /** Every "E3-SEM-1" the shared catalog row has been offered under. */
  offerings?: string[];
};

/**
 * A subject's year is saved as "E1-SEM-1". Seeded rows save only "SEM-1" and
 * carry the year in the code ("CSE-E1-SEM-1-01"), so either one counts.
 */
export function isSubjectForYear(subject: CatalogSubject, year: string): boolean {
  const wanted = year.toUpperCase();
  return (
    [subject.semester, ...(subject.offerings || [])].some((label) =>
      String(label || "")
        .toUpperCase()
        .startsWith(`${wanted}-`),
    ) ||
    subject.code.toUpperCase().includes(`-${wanted}-`)
  );
}
