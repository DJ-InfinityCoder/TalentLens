import { expect, test } from "@playwright/test";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";

async function docx(text: string) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' +
      text +
      "</w:t></w:r></w:p></w:body></w:document>",
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

test("batch accepts fifty mixed documents and detects duplicates", async ({
  page,
}) => {
  test.setTimeout(300000);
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
  const job = await page.request.post("/api/jobs", {
    multipart: {
      mode: "manual",
      title: "Batch verification",
      jdText: "Build and maintain SQL services and database systems.",
    },
  });
  expect(job.ok()).toBeTruthy();
  const { id } = await job.json();
  const approve = await page.request.post("/api/jobs/" + id + "/rubric", {
    data: {
      baseVersion: 0,
      accepted: [],
      rubric: {
        mustHave: ["SQL"],
        niceToHave: [],
        technical: 50,
        impact: 30,
        potential: 20,
        shortlist: 80,
        hold: 60,
        criteria: [],
      },
    },
  });
  expect(approve.ok()).toBeTruthy();
  await page.goto("/jobs/" + id + "/upload");
  const files = [];
  for (let i = 0; i < 50; i++) {
    const text = "Built SQL services. Synthetic project " + i;
    if (i % 2) {
      files.push({
        name: "resume-" + i + ".docx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        buffer: await docx(text),
      });
    } else {
      const pdf = await PDFDocument.create();
      pdf.addPage().drawText(text, { x: 40, y: 720 });
      files.push({
        name: "resume-" + i + ".pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await pdf.save()),
      });
    }
  }
  const picker = page.waitForEvent("filechooser", { timeout: 10000 });
  await page.getByRole("button", { name: "Browse files" }).click();
  await (await picker).setFiles(files);
  await expect(page.getByText("COMPLETE", { exact: true }).first()).toBeVisible(
    { timeout: 15000 },
  );
  await expect(page.getByText("COMPLETE", { exact: true })).toHaveCount(50, {
    timeout: 240000,
  });
  const duplicate = await page.request.post("/api/jobs/" + id + "/intake", {
    multipart: { file: files[0] },
  });
  expect(duplicate.status()).toBe(400);
  expect((await duplicate.json()).error).toMatch(/Duplicate/);
});
