import { driveId } from "./screening";

export type SheetRow = { number: number; cells: string[] };

export function detectSheetMapping(rows: SheetRow[]): { header: number; link: number } {
  const linkHeader = /\b(resume|résumé|cv|drive|link|url)\b/i;
  const scores = new Map<number, number>();
  for (const row of rows) {
    row.cells.forEach((cell, index) => {
      if (driveId(cell.trim())) scores.set(index, (scores.get(index) ?? 0) + 1);
    });
  }
  const link = [...scores].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (link === undefined) {
    const header = rows.findIndex((row) => row.cells.some((cell) => linkHeader.test(cell)));
    if (header < 0) return { header: 0, link: -1 };
    return { header, link: rows[header].cells.findIndex((cell) => linkHeader.test(cell)) };
  }

  const firstLink = rows.findIndex((row) => driveId(row.cells[link]?.trim() ?? ""));
  const priorRows = rows.slice(0, firstLink);
  const namedHeader = priorRows.findLastIndex((row) => linkHeader.test(row.cells[link] ?? ""));
  const populatedHeader = priorRows.findLastIndex((row) => Boolean(row.cells[link]?.trim()));
  return { header: Math.max(0, namedHeader >= 0 ? namedHeader : populatedHeader), link };
}
