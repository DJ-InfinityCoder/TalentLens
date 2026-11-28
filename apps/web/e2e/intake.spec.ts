import { test, expect } from "@playwright/test";
import { Workbook } from "exceljs";
test("spreadsheet previews, mixed Drive outcomes and comparison", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.goto("/login");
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
  await page.getByRole("link", { name: "New job" }).click();
  await page.getByLabel("Job title").fill("Spreadsheet intake " + Date.now());
  await page.getByLabel("Job description").fill("Build SQL services and maintain reliable reporting infrastructure.");
  await page.getByRole("button", { name: "Build manually" }).click();
  await page.getByRole("button", { name: "Approve version 1" }).click();
  await page.getByRole("button", { name: "Spreadsheet import" }).click();
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Applications");
  sheet.addRow(["Interview schedule"]);
  sheet.addRow(["Friday, 21 November"]);
  sheet.addRow(["Resume", "CGPA", "Student Name", "Roll No.", "College"]);
  for (let i = 0; i < 20; i++) {
    const fileId =
      (i < 3 ? "unshared_" : "synthetic_") + String(i).padStart(5, "0");
    const hyperlink =
      i >= 18
        ? "https://example.org/file"
        : "https://drive.google.com/file/d/" + fileId + "/view";
    sheet.addRow([{ text: "Resume " + i, hyperlink }, 8.2, "Demo Student " + i, "00" + i, "Example College"]);
  }
  await page.getByLabel("Drive link sheet").setInputFiles({
    name: "synthetic.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
  });
  await expect(page.getByText(/Invalid link/)).toHaveCount(2);
  const headerRow = page.getByRole("button", { name: "Header row" });
  const driveColumn = page.getByRole("button", { name: "Drive link column" });
  await expect(headerRow).toContainText("Row 3");
  await expect(driveColumn).toHaveText("Resume");
  await headerRow.click();
  await expect(page.getByRole("menuitemradio", { name: /Row 3/ })).toBeVisible();
  await driveColumn.click();
  await expect(page.getByRole("menuitemradio", { name: "Resume", exact: true })).toBeVisible();
  await expect(page.getByRole("menuitemradio", { name: /Row 3/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Additional source columns" }).click();
  for (const column of ["Student Name", "Roll No.", "College"]) {
    await page.getByRole("checkbox", { name: column, exact: true }).check();
  }
  await page.getByRole("button", { name: "Import 18 rows" }).click();
  await expect(page.getByRole("button", { name: "Import 0 rows" })).toBeDisabled();
  await expect(page.getByText(/18 received/)).toBeVisible();
  const intakeUrl = page.url();
  const context = page.context();
  await page.close();
  page = await context.newPage();
  await page.goto(intakeUrl);
  await expect(
    page.getByText("Enable link sharing on this Drive file", { exact: true }),
  ).toHaveCount(3, { timeout: 15000 });
  await expect(page.getByText("COMPLETE", { exact: true })).toHaveCount(15);
  const completedTrace = page.getByRole("button", {
    name: /^Demo Student \d+ \(C-\w+\).*Review ready.*COMPLETE/,
  }).first();
  if (await completedTrace.getAttribute("aria-expanded") !== "true") await completedTrace.click();
  const trace = page.getByRole("list", { name: /evaluation steps/ }).filter({ hasText: "Review evidence" }).first();
  await expect(trace).toBeVisible();
  const steps = trace.getByRole("listitem");
  await expect(steps).toHaveCount(6);
  const positions = await steps.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
  expect(positions.every((top, index) => index === 0 || top > positions[index - 1])).toBe(true);
  await expect(page.getByRole("button", { name: /Retry evaluation for/ }).first()).toBeVisible();
  await page.getByRole("link", { name: "Candidates", exact: true }).click();
  const studentResult = page.getByRole("row").filter({ has: page.getByRole("link", { name: /^Demo Student 3 \(C-\w+\)$/ }) });
  await expect(studentResult.getByRole("cell", { name: "003", exact: true })).toBeVisible();
  await expect(studentResult.getByRole("cell", { name: "Example College", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Compare", exact: true }).click();
  await expect(page.getByText("0 of 3 selected")).toBeVisible();
  const candidates = page.getByRole("checkbox", { name: /^Demo Student \d+ \(C-\w+\)$/ });
  await candidates.nth(0).check();
  await candidates.nth(1).check();
  await expect(
    page.getByRole("img", { name: "Technical, impact and potential scores" }),
  ).toBeVisible();
  await candidates.nth(2).check();
  await expect(page.getByText("3 of 3 selected")).toBeVisible();
  await expect(candidates.nth(3)).toBeDisabled();
  await page.setViewportSize({ width: 820, height: 1050 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  if (process.env.UI_SCREENSHOT)
    await page.screenshot({
      path: process.env.UI_SCREENSHOT.replace("jobs.png", "compare-tablet.png"),
    });
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByText("0 of 3 selected")).toBeVisible();

});
