import { describe, expect, it } from "vitest";
import { resumeLinks, resumeLinkPlatform } from "./resume-links";

describe("resume links", () => {
  it("keeps web links and drops unsafe schemes and credential-bearing URLs", () => {
    expect(resumeLinks({ resumeLinks: [
      { label: "GitHub", url: "https://github.com/example" },
      { label: "Unsafe", url: "javascript:alert(1)" },
      { label: "Credentials", url: "https://user:password@example.com" },
    ] })).toEqual([{ label: "GitHub", url: "https://github.com/example" }]);
  });

  it("recognizes platforms by hostname boundaries", () => {
    expect(resumeLinkPlatform("https://www.linkedin.com/in/example")).toBe("LinkedIn");
    expect(resumeLinkPlatform("https://linkedin.com.example.org/")).toBe("linkedin.com.example.org");
  });
});
