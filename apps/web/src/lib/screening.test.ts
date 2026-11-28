import { describe, it, expect } from "vitest";
import { criterion, defaultRubric, driveId, rubricSchema } from "./screening";
import { fingerprint, similarity } from "./fingerprint";
describe("review boundaries", () => {
  it("validates scale, terms and weights", () => {
    const c = { mode: "MUST", weight: 1, match: "any", scale: 10 };
    expect(
      criterion.safeParse({ ...c, kind: "CGPA", value: "11" }).success,
    ).toBe(false);
    expect(
      criterion.safeParse({ ...c, kind: "Keywords", value: "Python," }).success,
    ).toBe(false);
    expect(
      rubricSchema.safeParse({ ...defaultRubric, technical: 25 }).success,
    ).toBe(false);
  });
  it("limits Drive imports to supported file URLs", () => {
    expect(driveId("https://drive.google.com/file/d/abcdefghij12/view")).toBe(
      "abcdefghij12",
    );
    expect(
      driveId("https://drive.google.com.example.org/open?id=abcdefghij12"),
    ).toBeNull();
  });
  it("validates institution names, tags and aliases", () => {
    const rule = { kind: "Institution", mode: "MUST", weight: 1, match: "any", scale: 10 };
    expect(criterion.safeParse({ ...rule, value: "IIT, NIT, BITS Pilani|BITS" }).success).toBe(true);
    expect(criterion.safeParse({ ...rule, value: "IIT, |NIT" }).success).toBe(false);
  });
  it("estimates overlap of longer near-duplicate documents", () => {
    const a = Array.from({ length: 200 }, (_, i) => "word" + i).join(" ");
    expect(
      similarity(fingerprint(a), fingerprint(a + " additional work")),
    ).toBeGreaterThan(0.9);
  });
});
