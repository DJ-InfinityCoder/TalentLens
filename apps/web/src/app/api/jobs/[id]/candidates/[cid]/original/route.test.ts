import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { findFirst, readOriginal } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  readOriginal: vi.fn(),
}));
vi.mock("@/lib/access", () => ({ currentUser: async () => ({ id: "recruiter" }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { candidate: { findFirst } } }));
vi.mock("@/lib/storage", () => ({ readOriginal }));

const candidate = { displayId: "C-123", sourceUrl: null, filePath: "file", mimeType: "application/pdf" };
const request = () => GET(new Request("http://localhost/original"), {
  params: Promise.resolve({ id: "job", cid: "candidate" }),
});

describe("original resumes", () => {
  beforeEach(() => vi.resetAllMocks());

  it("serves a PDF inline through an ownership-scoped lookup", async () => {
    findFirst.mockResolvedValue(candidate);
    readOriginal.mockResolvedValue(new TextEncoder().encode("%PDF-example"));
    const response = await request();
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "candidate", jobId: "job", job: { userId: "recruiter" } },
    }));
    expect(response.headers.get("content-disposition")).toBe('inline; filename="C-123.pdf"');
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.text()).toBe("%PDF-example");
  });

  it("opens a validated Drive file in the Drive viewer", async () => {
    findFirst.mockResolvedValue({
      ...candidate, sourceUrl: "https://drive.google.com/open?id=test-file-id&resourcekey=key",
    });
    const response = await request();
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://drive.google.com/file/d/test-file-id/view?resourcekey=key");
    expect(readOriginal).not.toHaveBeenCalled();
  });

  it("rejects unavailable records and unsupported Drive links", async () => {
    findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      ...candidate, sourceUrl: "https://example.com/file/d/test-file-id/view",
    });
    expect((await request()).status).toBe(404);
    expect((await request()).status).toBe(404);
    expect(readOriginal).not.toHaveBeenCalled();
  });
});
