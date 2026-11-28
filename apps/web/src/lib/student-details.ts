import { z } from "zod";

const fields = {
  name: ["studentname", "candidatename", "applicantname", "fullname", "nameofstudent", "nameofcandidate", "name"],
  roll: ["rollno", "rollnumber", "studentrollno", "studentrollnumber", "universityrollno", "roll", "studentid"],
  college: ["collegename", "college", "institutename", "institute", "institutionname", "institution", "universityname", "university"],
} as const;

export function studentDetails(sheetData: unknown) {
  const data = z.record(z.unknown()).safeParse(sheetData).data ?? {};
  const normalized = new Map<string, string>();
  for (const [label, value] of Object.entries(data)) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const text = String(value).trim();
    if (text) normalized.set(label.toLowerCase().replace(/[^a-z0-9]/g, ""), text);
  }
  const find = (keys: readonly string[]) => keys.map((key) => normalized.get(key)).find(Boolean) ?? null;
  return { name: find(fields.name), roll: find(fields.roll), college: find(fields.college) };
}

export function candidateLabel(displayId: string, name?: string | null) {
  return name ? `${name} (${displayId})` : displayId;
}
