import { describe, expect, it } from "vitest";
import { candidateLabel, studentDetails } from "./student-details";

describe("imported student details", () => {
  it("recognizes common headings and preserves text roll numbers", () => {
    expect(studentDetails({ "Student Name": " Demo Student ", "Roll No.": "0012", "College Name": "NIT Delhi" }))
      .toEqual({ name: "Demo Student", roll: "0012", college: "NIT Delhi" });
  });

  it("only reads recognized fields and tolerates legacy data", () => {
    expect(studentDetails({ SNo: "4", Resume: "North College", Branch: "CS" }))
      .toEqual({ name: null, roll: null, college: null });
    expect(studentDetails({ "University Roll No.": 451, University: "Example University" }))
      .toEqual({ name: null, roll: "451", college: "Example University" });
    expect(studentDetails(null)).toEqual({ name: null, roll: null, college: null });
  });

  it("shows the candidate ID beside a known name and handles missing names", () => {
    expect(candidateLabel("C-123", "Demo Student")).toBe("Demo Student (C-123)");
    expect(candidateLabel("C-123", null)).toBe("C-123");
  });
});
