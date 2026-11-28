import { describe, it, expect } from "vitest";
import { detectSheetMapping } from "./sheet-mapping";

const drive = "https://drive.google.com/file/d/example-file-id/view";
const rows = (...entries: string[][]) => entries.map((cells, index) => ({ cells, number: index + 1 }));

describe("spreadsheet mapping", () => {
  it("finds the application header after title and date rows", () => {
    expect(detectSheetMapping(rows(
      ["Interview schedule"], ["Friday, 21 November"], ["S.No", "Resume URL", "CGPA"],
      ["1", "Private file", "8.2"], ["2", drive, "8.4"],
    ))).toEqual({ header: 2, link: 1 });
  });

  it("finds the most populated Drive column", () => {
    expect(detectSheetMapping(rows(
      ["Interview recording", "Resume"], [drive, drive], ["", drive],
    ))).toEqual({ header: 0, link: 1 });
  });

  it("recognizes named headers without usable links and leaves unknown columns unselected", () => {
    expect(detectSheetMapping(rows(["Title"], ["S.No", "Resume"], ["1", "bad link"])))
      .toEqual({ header: 1, link: 1 });
    expect(detectSheetMapping(rows(["Candidate"], ["Name"]))).toEqual({ header: 0, link: -1 });
  });
});
