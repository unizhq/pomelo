import ExcelJS from "exceljs";
import { branchKey } from "../utils/branch.util";
import { catalogCode } from "./catalog.service";

/**
 * The only workbook a HOD can upload. A hidden identity sheet ties it to one
 * semester and branch; internal codes, batch and ids are filled by the server.
 */
export const BRANCH_TEMPLATE_VERSION = "1";
const IDENTITY_SHEET = "UniZ Template";
const SUBJECT_SHEET = "Subjects";
const MARKER = "UNIZ_BRANCH_SUBJECTS";
export const MAX_SUBJECT_ROWS = 300;

export const BRANCH_TEMPLATE_HEADERS = [
  "Year",
  "Subject Code",
  "Subject Name",
  "Credits",
  "Category",
  "Elective Group",
  "Subjects To Choose",
] as const;

export const CATEGORIES = [
  "Core",
  "Professional Elective",
  "Open Elective",
  "NPTEL",
] as const;

const CATEGORY_TYPES: Record<string, string> = {
  CORE: "CORE",
  "PROFESSIONAL ELECTIVE": "PE",
  "OPEN ELECTIVE": "OPEN_ELECTIVE",
  NPTEL: "NPTEL",
};

export type BranchSubject = {
  row: number;
  academicYear: string;
  code: string;
  name: string;
  credits: number;
  category: string;
  subjectType: string;
  groupName: string;
  groupCode: string;
  chooseCount: number;
  isMandatory: boolean;
};

export type BranchGroup = {
  academicYear: string;
  groupCode: string;
  groupName: string;
  selectionLimit: number;
  options: number;
};

export type SheetError = { row?: number; message: string };

export type ParsedBranchSheet = {
  subjects: BranchSubject[];
  groups: BranchGroup[];
  errors: SheetError[];
};

export async function buildBranchTemplate(identity: {
  semesterId: string;
  semesterName: string;
  branch: string;
}): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "UniZ";

  const sheet = workbook.addWorksheet(SUBJECT_SHEET);
  sheet.addRow([...BRANCH_TEMPLATE_HEADERS]);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  [8, 18, 48, 10, 24, 28, 20].forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
  for (let row = 2; row <= MAX_SUBJECT_ROWS + 1; row++) {
    sheet.getCell(row, 1).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"E1,E2,E3,E4"'],
    };
    sheet.getCell(row, 2).numFmt = "@";
    sheet.getCell(row, 5).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`"${CATEGORIES.join(",")}"`],
    };
  }

  const help = workbook.addWorksheet("Instructions");
  help.getColumn(1).width = 110;
  help.getColumn(1).alignment = { wrapText: true, vertical: "top" };
  [
    `${identity.branch} subjects for ${identity.semesterName}`,
    "Fill the Subjects sheet, one subject per row. Do not rename, add or remove columns.",
    "Year: E1, E2, E3 or E4. Credits: 0 to 30, in steps of 0.5.",
    "Category: Core, Professional Elective, Open Elective or NPTEL.",
    "For a choice, give every option the same Elective Group name (for example PE 1) and the same Subjects To Choose number.",
    "Core subjects are compulsory: leave Elective Group and Subjects To Choose empty.",
    "A compulsory NPTEL course also leaves both empty.",
    `Up to ${MAX_SUBJECT_ROWS} subjects. This workbook works only for this branch and semester.`,
  ].forEach((text) => help.addRow([text]));

  const meta = workbook.addWorksheet(IDENTITY_SHEET, { state: "veryHidden" });
  meta.addRow([MARKER]);
  meta.addRow([BRANCH_TEMPLATE_VERSION]);
  meta.addRow([identity.semesterId]);
  meta.addRow([identity.branch]);

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** Plain text of a cell. Formulas are read as their result, never evaluated. */
function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const cell = value as {
      richText?: Array<{ text?: string }>;
      result?: unknown;
      text?: unknown;
    };
    if (Array.isArray(cell.richText)) {
      return cell.richText.map((part) => part.text || "").join("").trim();
    }
    if ("result" in cell) return text(cell.result);
    if ("text" in cell) return text(cell.text);
    return "";
  }
  return String(value).replace(/\s+/g, " ").trim();
}

export type SheetRow = { row: number; cells: string[] };

/** Row rules, kept free of Excel so they can be exercised directly. */
export function validateBranchRows(rows: SheetRow[]): ParsedBranchSheet {
  const errors: SheetError[] = [];
  const subjects: BranchSubject[] = [];
  const seenCodes = new Map<string, number>();
  const groups = new Map<string, BranchGroup & { firstRow: number }>();

  if (rows.length === 0) {
    errors.push({ message: "Add at least one subject row." });
  }
  if (rows.length > MAX_SUBJECT_ROWS) {
    errors.push({ message: `The sheet has ${rows.length} rows. The limit is ${MAX_SUBJECT_ROWS}.` });
    return { subjects: [], groups: [], errors };
  }

  for (const { row, cells } of rows) {
    const [rawYear, rawCode, rawName, rawCredits, rawCategory, rawGroup, rawChoose] =
      BRANCH_TEMPLATE_HEADERS.map((_, i) => String(cells[i] ?? "").replace(/\s+/g, " ").trim());
    const before = errors.length;
    const fail = (message: string) => errors.push({ row, message: `Row ${row}: ${message}` });

    const academicYear = rawYear.toUpperCase();
    if (!/^E[1-4]$/.test(academicYear)) fail("Year must be E1, E2, E3 or E4.");

    const code = rawCode.toUpperCase();
    if (!code) fail("Subject Code is required.");
    else if (!/^[A-Z0-9][A-Z0-9 _./-]{0,29}$/.test(code)) {
      fail("Subject Code can use letters, numbers, spaces and . _ / - only, up to 30 characters.");
    }

    if (!rawName) fail("Subject Name is required.");
    else if (rawName.length > 150) fail("Subject Name must be 150 characters or fewer.");

    const credits = Number(rawCredits);
    if (rawCredits === "" || !Number.isFinite(credits) || credits < 0 || credits > 30 || (credits * 2) % 1 !== 0) {
      fail("Credits must be a number from 0 to 30, in steps of 0.5.");
    }

    const subjectType = CATEGORY_TYPES[rawCategory.toUpperCase()];
    if (!subjectType) fail(`Category must be one of ${CATEGORIES.join(", ")}.`);

    let chooseCount = 1;
    const groupName = rawGroup;
    const isChoice = groupName !== "";
    if ((subjectType === "PE" || subjectType === "OPEN_ELECTIVE") && !isChoice) {
      fail("Electives need an Elective Group.");
    }
    if (subjectType === "CORE" && isChoice) fail("Core subjects cannot be in an Elective Group.");
    if (isChoice) {
      if (groupName.length > 80) fail("Elective Group must be 80 characters or fewer.");
      chooseCount = rawChoose === "" ? 1 : Number(rawChoose);
      if (!Number.isInteger(chooseCount) || chooseCount < 1) {
        fail("Subjects To Choose must be a whole number, 1 or more.");
      }
    } else if (rawChoose !== "") {
      fail("Subjects To Choose is only for rows with an Elective Group.");
    }

    if (code) {
      const key = `${academicYear}|${catalogCode(code)}`;
      const earlier = seenCodes.get(key);
      if (earlier) fail(`Subject Code ${code} is already used for ${academicYear} on row ${earlier}.`);
      else seenCodes.set(key, row);
    }

    if (errors.length !== before) continue;

    const groupCode = isChoice
      ? `${academicYear}-${groupName.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}`
      : "";
    if (isChoice) {
      const group = groups.get(groupCode);
      if (!group) {
        groups.set(groupCode, {
          academicYear,
          groupCode,
          groupName,
          selectionLimit: chooseCount,
          options: 1,
          firstRow: row,
        });
      } else if (group.selectionLimit !== chooseCount) {
        fail(`Subjects To Choose for "${groupName}" differs from row ${group.firstRow}.`);
        continue;
      } else {
        group.options += 1;
      }
    }

    subjects.push({
      row,
      academicYear,
      code,
      name: rawName,
      credits,
      category: CATEGORIES.find((c) => c.toUpperCase() === rawCategory.toUpperCase())!,
      subjectType,
      groupName,
      groupCode,
      chooseCount,
      isMandatory: !isChoice,
    });
  }

  for (const group of groups.values()) {
    if (group.options < group.selectionLimit) {
      errors.push({
        row: group.firstRow,
        message: `"${group.groupName}" (${group.academicYear}) asks students to choose ${group.selectionLimit} but lists only ${group.options}.`,
      });
    }
  }

  return {
    subjects,
    groups: [...groups.values()].map(({ firstRow: _firstRow, ...group }) => group),
    errors,
  };
}

export async function parseBranchWorkbook(
  buffer: Buffer,
  expected: { semesterId: string; branch: string },
): Promise<ParsedBranchSheet> {
  const reject = (message: string): ParsedBranchSheet => ({
    subjects: [],
    groups: [],
    errors: [{ message }],
  });
  const useTemplate = "Download the template for this semester and branch, fill it, and upload it.";

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  } catch {
    return reject(`This is not a readable .xlsx workbook. ${useTemplate}`);
  }

  const meta = workbook.getWorksheet(IDENTITY_SHEET);
  const sheet = workbook.getWorksheet(SUBJECT_SHEET);
  const metaValue = (row: number) => text(meta?.getCell(row, 1).value);
  if (!meta || !sheet || metaValue(1) !== MARKER) {
    return reject(`This is not the UniZ subject template. ${useTemplate}`);
  }
  if (metaValue(2) !== BRANCH_TEMPLATE_VERSION) {
    return reject(`This template is out of date. ${useTemplate}`);
  }
  if (metaValue(3) !== expected.semesterId || branchKey(metaValue(4)) !== expected.branch) {
    return reject(
      `This workbook is for ${metaValue(4)} in ${metaValue(3)}, not ${expected.branch} in ${expected.semesterId}. ${useTemplate}`,
    );
  }

  const headers: string[] = [];
  sheet.getRow(1).eachCell({ includeEmpty: true }, (cell, column) => {
    headers[column - 1] = text(cell.value);
  });
  while (headers.length && !headers[headers.length - 1]) headers.pop();
  if (
    headers.length !== BRANCH_TEMPLATE_HEADERS.length ||
    BRANCH_TEMPLATE_HEADERS.some((header, i) => headers[i] !== header)
  ) {
    return reject(`The column headings were changed. ${useTemplate}`);
  }

  const rows: SheetRow[] = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const cells = BRANCH_TEMPLATE_HEADERS.map((_, i) => text(row.getCell(i + 1).value));
    if (cells.some(Boolean)) rows.push({ row: number, cells });
  });

  return validateBranchRows(rows);
}
