import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultRubric } from "@/lib/screening";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  ownedJob: vi.fn(), agent: vi.fn(), allowRequest: vi.fn(),
  transaction: vi.fn(), updateJob: vi.fn(), updateRubric: vi.fn(),
}));
vi.mock("@/lib/access", () => ({ ownedJob: mocks.ownedJob, agent: mocks.agent }));
vi.mock("@/lib/limit", () => ({ allowRequest: mocks.allowRequest }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));

const updatedAt = new Date("2026-11-24T00:00:00.000Z");
const job = {
  id: "job-1", userId: "recruiter", status: "RUBRIC_READY",
  activeRubricId: null, updatedAt, jdText: "Build TypeScript services and maintain reliable systems.",
  rubrics: [{ id: "draft", version: 0, approvedAt: null }],
};
const call = (draftRevision = updatedAt.toISOString()) => POST(
  new Request("http://localhost/generate", { method: "POST", body: JSON.stringify({ draftRevision }) }),
  { params: Promise.resolve({ id: job.id }) },
);

describe("AI rubric draft generation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.ownedJob.mockResolvedValue(job);
    mocks.allowRequest.mockResolvedValue(true);
    mocks.updateJob.mockResolvedValue({ count: 1 });
    mocks.transaction.mockImplementation((callback) => callback({
      job: { updateMany: mocks.updateJob }, rubric: { update: mocks.updateRubric },
    }));
    mocks.agent.mockResolvedValue({ rubric: defaultRubric, biasFindings: [] });
  });

  it("uses the stored JD and saves the generated rubric as an unapproved draft", async () => {
    expect((await call()).status).toBe(200);
    expect(mocks.agent).toHaveBeenCalledWith("/v1/rubric/generate", { jdText: job.jdText });
    expect(mocks.updateRubric).toHaveBeenCalledWith({
      where: { id: "draft", jobId: job.id, approvedAt: null },
      data: { content: defaultRubric, biasFindings: [] },
    });
  });

  it("rejects stale and closed drafts before calling the model", async () => {
    expect((await call(new Date(0).toISOString())).status).toBe(409);
    mocks.ownedJob.mockResolvedValue({ ...job, status: "CLOSED" });
    expect((await call()).status).toBe(409);
    expect(mocks.agent).not.toHaveBeenCalled();
  });

  it("keeps the draft if generation fails or another request changes the job", async () => {
    mocks.agent.mockRejectedValueOnce(new Error("offline"));
    expect((await call()).status).toBe(422);
    mocks.updateJob.mockResolvedValue({ count: 0 });
    expect((await call()).status).toBe(409);
    expect(mocks.updateRubric).not.toHaveBeenCalled();
  });
});
