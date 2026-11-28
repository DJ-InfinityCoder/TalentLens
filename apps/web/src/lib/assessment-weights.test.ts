import { describe, expect, it } from "vitest";
import { assessmentWeights, balanceWeights, type WeightInputs } from "./assessment-weights";

describe("assessment weights", () => {
  it("fills the third value from either pair", () => {
    expect(balanceWeights({ technical: "50", impact: "20", potential: "" }, "impact", "technical").potential).toBe("30");
    expect(balanceWeights({ technical: "", impact: "20", potential: "15" }, "potential", "impact").technical).toBe("65");
    expect(balanceWeights({ technical: "50", impact: "", potential: "15" }, "technical", "potential").impact).toBe("35");
  });

  it("keeps the latest edit and reduces the earlier weight to fit", () => {
    expect(balanceWeights({ technical: "65", impact: "45", potential: "10" }, "impact", "technical"))
      .toEqual({ technical: "55", impact: "45", potential: "0" });
  });

  it.each(assessmentWeights)("sets both other weights to zero when %s reaches 100", (edited) => {
    const values = { technical: "", impact: "", potential: "", [edited]: "100" };
    expect(balanceWeights(values, edited, null))
      .toEqual({ technical: "0", impact: "0", potential: "0", [edited]: "100" });
  });

  it("rebalances when editing a field that was set to zero by a 100% weight", () => {
    const values = balanceWeights({ technical: "100", impact: "30", potential: "20" }, "technical", "impact");
    expect(balanceWeights({ ...values, impact: "25" }, "impact", "technical"))
      .toEqual({ technical: "75", impact: "25", potential: "0" });
  });

  it.each(["-1", "101", "5.5"])("leaves invalid input %s for validation without changing other weights", (value) => {
    const values = { technical: value, impact: "30", potential: "20" };
    expect(balanceWeights(values, "technical", "impact")).toEqual(values);
  });

  it("allocates exactly 100 for every pair of valid whole percentages", () => {
    for (const edited of assessmentWeights) {
      for (const fixed of assessmentWeights.filter((weight) => weight !== edited)) {
        for (let latest = 0; latest <= 100; latest++) {
          for (let earlier = 0; earlier <= 100; earlier++) {
            const values: WeightInputs = {
              technical: "", impact: "", potential: "",
              [edited]: String(latest), [fixed]: String(earlier),
            };
            const result = balanceWeights(values, edited, fixed);
            const amounts = assessmentWeights.map((weight) => Number(result[weight]));
            if (result[edited] !== String(latest) ||
                result[fixed] !== String(Math.min(earlier, 100 - latest)) ||
                amounts.some((amount) => amount < 0 || amount > 100) ||
                amounts.reduce((sum, amount) => sum + amount, 0) !== 100) {
              throw new Error(`Incorrect allocation for ${edited}=${latest}, ${fixed}=${earlier}`);
            }
          }
        }
      }
    }
  });

  it("lets the recruiter clear a number while editing", () => {
    const values = { technical: "", impact: "30", potential: "20" };
    expect(balanceWeights(values, "technical", "impact")).toEqual(values);
  });
});
