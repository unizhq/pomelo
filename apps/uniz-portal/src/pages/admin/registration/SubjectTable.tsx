export type SubjectLine = {
  academicYear: string;
  code: string;
  name: string;
  credits: number;
  isMandatory: boolean;
  subjectType?: string;
  groupName: string;
  chooseCount: number;
};

const CATEGORY: Record<string, string> = {
  CORE: "Core",
  PE: "Professional elective",
  OPEN_ELECTIVE: "Open elective",
  NPTEL: "NPTEL",
};

/** A branch's subjects as students will be offered them. */
export default function SubjectTable({ subjects }: { subjects: SubjectLine[] }) {
  return (
    <div
      className="max-h-[50vh] overflow-auto rounded-md border border-border"
      role="region"
      aria-label="Subjects"
      tabIndex={0}
    >
      <table className="w-full min-w-[640px] text-left text-dense">
        <thead className="sticky top-0 bg-surface-2 text-text-2">
          <tr>
            {["Year", "Code", "Subject", "Credits", "Category", "Choice"].map((heading) => (
              <th key={heading} scope="col" className="px-3 py-2 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {subjects.map((s) => (
            <tr key={`${s.academicYear}-${s.code}`} className="border-t border-border align-top">
              <td className="px-3 py-2">{s.academicYear}</td>
              <td className="px-3 py-2 tabular-nums">{s.code}</td>
              <td className="break-words px-3 py-2 text-head">{s.name}</td>
              <td className="px-3 py-2 tabular-nums">{s.credits}</td>
              <td className="px-3 py-2">{CATEGORY[s.subjectType || ""] || s.subjectType}</td>
              <td className="px-3 py-2">
                {s.isMandatory ? "Compulsory" : `${s.groupName}: choose ${s.chooseCount}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
