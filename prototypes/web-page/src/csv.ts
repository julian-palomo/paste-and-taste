// The blind sheet and its key. Ingredient lines hold commas and quotes, so
// cells are quoted; a spreadsheet set to Spanish may save it back with
// semicolons, which reading accepts.

import { readFile, writeFile } from "node:fs/promises";

const quoted = (cell: string | number) => {
  const text = String(cell);
  return /[",;\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export async function writeCsv(
  path: string,
  head: string[],
  rows: (string | number)[][],
): Promise<void> {
  await writeFile(path, `${[head, ...rows].map((row) => row.map(quoted).join(",")).join("\n")}\n`);
}

/** Every row after the header, as cells; quoted cells may hold the delimiter, quotes and new lines. */
export async function readCsv(path: string): Promise<string[][]> {
  const text = (await readFile(path, "utf8")).replace(/^\uFEFF/, "");
  const firstLine = text.slice(0, text.indexOf("\n") >>> 0);
  const delimiter = firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') inQuotes = false;
      else cell += char;
    } else if (char === '"') inQuotes = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
  }
  return rows.slice(1).map((cells) => cells.map((value) => value.trim()));
}
