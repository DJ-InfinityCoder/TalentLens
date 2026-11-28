import { z } from "zod";
export const criterionKinds = [
  "CGPA", "Keywords", "Degree", "Institution", "Experience", "Location", "Custom",
] as const;
export const criterion = z
  .object({
    kind: z.enum(criterionKinds),
    mode: z.enum(["MUST", "SHOULD", "EXCLUDE"]),
    value: z.string().trim().min(1).max(300),
    scale: z.number().positive().max(100),
    match: z.enum(["any", "all"]),
    weight: z.number().int().min(0).max(100),
  })
  .refine((c) => {
    if (c.kind === "Keywords" || c.kind === "Institution")
      return c.value
        .split(",")
        .every((s) => s.split("|").every((x) => x.trim()));
    if (!["CGPA", "Experience"].includes(c.kind)) return true;
    const n = Number(c.value);
    return (
      Number.isFinite(n) && n >= 0 && n <= (c.kind === "CGPA" ? c.scale : 80)
    );
  }, "Check the criterion value and scale.");
const percent = z.number().int().min(0).max(100);
export const rubricSchema = z
  .object({
    mustHave: z.array(z.string().trim().min(1)).max(80),
    niceToHave: z.array(z.string().trim().min(1)).max(80),
    technical: percent,
    impact: percent,
    potential: percent,
    shortlist: percent,
    hold: percent,
    criteria: z.array(criterion).max(100),
  })
  .refine(
    (r) => r.technical + r.impact + r.potential === 100 && r.shortlist > r.hold,
    "Weights must total 100 and shortlist must exceed hold.",
  );
export type RubricData = z.infer<typeof rubricSchema>;
export const defaultRubric: RubricData = {
  mustHave: [],
  niceToHave: [],
  technical: 50,
  impact: 30,
  potential: 20,
  shortlist: 80,
  hold: 60,
  criteria: [],
};
export const biasSchema = z.array(
  z.object({ phrase: z.string(), issue: z.string(), suggestion: z.string() }),
);
export function driveId(value: string) {
  try {
    const u = new URL(value);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      ![
        "docs.google.com",
        "drive.google.com",
        "drive.usercontent.google.com",
      ].includes(u.hostname)
    )
      return null;
    const id =
      u.pathname.match(/\/d\/([\w-]+)(?:\/|$)/)?.[1] ??
      u.searchParams.get("id");
    return id && /^[\w-]{10,160}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
