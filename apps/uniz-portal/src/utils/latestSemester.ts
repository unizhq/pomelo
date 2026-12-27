export type SemesterChoice = { year: string; semester: 1 | 2 };

// Same two id shapes the academics service reads (grades.util.ts).
const YEAR_SEMESTER = /(?:^|-)E([1-4])-SEM-?([12])$/i;
const ACADEMIC_YEAR_SEMESTER = /^AY-(\d{4})-\d{2}-[A-Z](\d{2})-SEM-?([12])$/i;

function rankOf(id: string): number | null {
  const match = YEAR_SEMESTER.exec(id);
  if (match) return (Number(match[1]) - 1) * 2 + (Number(match[2]) - 1);

  const academic = ACADEMIC_YEAR_SEMESTER.exec(id);
  if (!academic) return null;
  const studyYear = Number(academic[1]) - (2000 + Number(academic[2])) - 1;
  if (studyYear < 1 || studyYear > 4) return null;
  return (studyYear - 1) * 2 + (Number(academic[3]) - 1);
}

/** The furthest-along semester among the ids, or null if none can be placed. */
export function latestSemester(ids: string[]): SemesterChoice | null {
  const ranks = ids.map(rankOf).filter((rank): rank is number => rank !== null);
  if (ranks.length === 0) return null;
  const top = Math.max(...ranks);
  return {
    year: `E${Math.floor(top / 2) + 1}`,
    semester: top % 2 === 0 ? 1 : 2,
  };
}
