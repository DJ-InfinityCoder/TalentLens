import { test, expect } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
test("recruiter generates and versions a rubric, screens a resume and exports a decision", async ({
  page,
}) => {
  await page.goto("/login");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "TalentLens" })).toHaveAttribute("href", "/");
  await page
    .getByLabel("Email", { exact: true })
    .fill("demo@talentlens.example");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Jobs", exact: true }),
  ).toBeVisible();
  const account = header.getByRole("button", { name: "Account menu" });
  await expect(account).toBeVisible();
  await expect(header.getByRole("link", { name: "Jobs", exact: true })).toHaveCount(0);
  await account.click();
  await expect(page.getByRole("menu", { name: "Recruiter account" }).getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  const search = page.getByRole("searchbox", { name: "Search jobs" });
  await search.fill("no matching job " + Date.now());
  await expect(page.getByText("No jobs match your search")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await page.getByRole("button", { name: "Filter by status: All" }).click();
  await page.getByRole("menuitemradio", { name: /^Closed/ }).click();
  const closedFilter = page.getByRole("button", { name: "Filter by status: Closed" });
  await expect(closedFilter).toBeVisible();
  await closedFilter.click();
  await page.getByRole("menuitemradio", { name: /^All statuses/ }).click();
  if (process.env.UI_SCREENSHOT)
    await page.screenshot({ path: process.env.UI_SCREENSHOT, fullPage: true });
  await page.getByRole("link", { name: "New job" }).click();
  const title = "Database engineer " + Date.now();
  await page.getByLabel("Job title").fill(title);
  await page
    .getByLabel("Job description")
    .fill("Build SQL services and maintain reliable reporting infrastructure.");
  await page.getByRole("button", { name: "Build manually" }).click();
  const technicalWeight = page.getByRole("spinbutton", { name: "technical weight in percent" });
  await technicalWeight.fill("55");
  const generate = page.getByRole("button", { name: "Generate with AI" });
  const replaceDraft = page.getByRole("alertdialog", { name: "Replace unsaved rubric edits?" });
  await generate.click();
  await replaceDraft.getByRole("button", { name: "Keep editing" }).click();
  await expect(technicalWeight).toHaveValue("55");
  await generate.click();
  await Promise.all([
    page.waitForEvent("load"),
    replaceDraft.getByRole("button", { name: "Generate draft" }).click(),
  ]);
  await page.getByRole("button", { name: "Approve version 1" }).click();
  await expect(
    page.getByRole("heading", { name: "Candidate intake" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Rubric", exact: true }).click();
  await page.getByRole("button", { name: "Approve version 2" }).click();
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("Built SQL services.", { x: 50, y: 750 });
  await page.locator("input[type=file]").setInputFiles({
    name: "synthetic.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  await expect(page.getByText("COMPLETE", { exact: true })).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("link", { name: "Candidates", exact: true }).click();
  await page.getByRole("link", { name: /^C-/ }).click();
  const jobSections = page.getByRole("navigation", { name: "Job sections" });
  await expect(jobSections.getByRole("link", { name: "Candidates" })).toHaveAttribute("aria-current", "location");
  await expect(
    page.getByRole("heading", { name: "Screening recommendation" }),
  ).toBeVisible();
  await expect(page.getByText("Shortlist", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Technical" })).toBeVisible();
  const redactedResume = page.getByRole("button", { name: "Redacted resume" });
  await redactedResume.click();
  await expect(page.getByRole("region", { name: "Redacted resume text" })).toBeVisible();
  await redactedResume.click();
  const originalLink = page.getByRole("link", { name: "View original PDF" });
  const original = await page.request.get((await originalLink.getAttribute("href"))!);
  expect(original.headers()["content-type"]).toContain("application/pdf");
  const agentActivity = page.getByRole("button", { name: /^Agent activity/ });
  await agentActivity.focus();
  await page.keyboard.press("Enter");
  await expect(agentActivity).toHaveAttribute("aria-expanded", "true");
  const calls = page.getByRole("list", { name: "Recorded agent calls" });
  await calls.getByRole("button").first().click();
  await expect(calls.getByText("Input tokens", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Decision", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Shortlisted", exact: true }).click();
  await page
    .getByLabel("Decision note")
    .fill("Invite for a technical discussion.");
  await page.getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.getByRole("button", { name: "Draft invite email" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close draft" }).click();
  await page.getByRole("link", { name: "Candidates", exact: true }).click();
  for (const format of ["CSV", "PDF"]) {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export " + format }).click();
    expect((await download).suggestedFilename()).toContain(
      format.toLowerCase(),
    );
  }
  await page.getByRole("link", { name: "Audit trail" }).click();
  await expect(jobSections.getByRole("link", { name: "Audit trail" })).toHaveAttribute("aria-current", "page");
  await expect(account).toBeVisible();
  const timeline = page.getByRole("region", { name: "Activity timeline" });
  await expect(page.getByRole("region", { name: "Candidate processing costs" })).toBeVisible();
  const decisionEvent = timeline.getByRole("listitem").filter({ hasText: "Decision recorded" });
  await expect(decisionEvent).toBeVisible();
  await decisionEvent.getByRole("button", { name: "Event details" }).click();
  await expect(decisionEvent.getByText("Invite for a technical discussion.")).toBeVisible();
  await timeline.getByRole("button", { name: "Filter audit actions" }).click();
  await timeline.getByRole("menuitemradio", { name: "Decision recorded" }).click();
  await timeline.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(timeline.getByRole("listitem")).toHaveCount(1);
  await timeline.getByRole("link", { name: "Clear filter" }).click();
  await page.getByRole("button", { name: "Close job", exact: true }).click();
  const closeDialog = page.getByRole("alertdialog", { name: "Close this job?" });
  await closeDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(closeDialog).toBeHidden();
  await page.getByRole("button", { name: "Close job", exact: true }).click();
  await closeDialog.getByRole("button", { name: "Confirm close" }).click();
  await expect(timeline.getByText("Job closed", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Reopen job" }).click();
  await expect(timeline.getByText("Job reopened", { exact: true })).toBeVisible();
});
