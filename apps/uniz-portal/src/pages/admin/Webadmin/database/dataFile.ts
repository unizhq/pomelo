// CSV and JSON for the database grid's import and export.

// A spreadsheet runs a cell that starts like a formula, so those get a leading quote.
const FORMULA_START = /^(?:[=@]|[+-](?![\d.]))/;

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const lines = [columns, ...rows.map((row) => columns.map((column) => row[column]))];
  return lines.map((line) => line.map(csvCell).join(",")).join("\r\n");
}

function csvRecords(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === ",") {
      record.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      record.push(cell);
      records.push(record);
      record = [];
      cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("A quoted value in the file is never closed.");
  if (cell !== "" || record.length > 0) records.push([...record, cell]);
  return records.filter((line) => line.some((value) => value !== ""));
}

// Empty cells are left out, so the column takes its default.
export function parseImport(
  fileName: string,
  text: string,
  columns: string[],
): Record<string, unknown>[] {
  const clean = text.replace(/^\uFEFF/, "");
  let rows: Record<string, unknown>[];
  if (fileName.toLowerCase().endsWith(".json")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(clean);
    } catch {
      throw new Error("The file is not valid JSON.");
    }
    if (!Array.isArray(parsed) || parsed.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
      throw new Error("The JSON file must be a list of rows.");
    }
    rows = parsed as Record<string, unknown>[];
  } else {
    const [header, ...records] = csvRecords(clean);
    if (!header) throw new Error("The file is empty.");
    rows = records.map((record, index) => {
      if (record.length !== header.length) {
        throw new Error(`Line ${index + 2} has ${record.length} values, but there are ${header.length} columns.`);
      }
      return Object.fromEntries(
        header.map((name, i) => {
          const value = record[i];
          return [name, value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value];
        }),
      );
    });
  }
  const unknownColumn = rows.flatMap((row) => Object.keys(row)).find((name) => !columns.includes(name));
  if (unknownColumn !== undefined) throw new Error(`This table has no column called ${unknownColumn}.`);
  const filled = rows
    .map((row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== "" && value !== null)))
    .filter((row) => Object.keys(row).length > 0);
  if (filled.length === 0) throw new Error("The file has no rows.");
  return filled;
}

export function downloadFile(name: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
