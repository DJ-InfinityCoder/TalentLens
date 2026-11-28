import { z } from "zod";

const webUrl = z.string().max(2048).refine((value) => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !!url.hostname &&
      !url.username && !url.password && !/[\s\\]/.test(value);
  } catch {
    return false;
  }
});

const resumeLink = z.object({
  label: z.string().min(1).max(120),
  url: webUrl,
});
export const resumeLinksSchema = z.array(z.unknown()).max(100).transform((entries) =>
  entries.flatMap((entry) => {
    const parsed = resumeLink.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  }),
);

export function resumeLinks(profile: unknown) {
  return z.object({ resumeLinks: resumeLinksSchema.catch([]).default([]) })
    .safeParse(profile).data?.resumeLinks ?? [];
}

export function resumeLinkPlatform(url: string) {
  const domain = new URL(url).hostname.replace(/^www\./, "");
  const platforms = [
    ["linkedin.com", "LinkedIn"], ["github.com", "GitHub"], ["gitlab.com", "GitLab"],
    ["leetcode.com", "LeetCode"], ["codeforces.com", "Codeforces"], ["hackerrank.com", "HackerRank"],
    ["codechef.com", "CodeChef"], ["atcoder.jp", "AtCoder"], ["kaggle.com", "Kaggle"],
    ["behance.net", "Behance"], ["dribbble.com", "Dribbble"],
  ];
  return platforms.find(([host]) => domain === host || domain.endsWith(`.${host}`))?.[1] ?? domain;
}
