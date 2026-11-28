import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";

const { WEBHOOK_SECRET, AGENT_API_KEY, DEMO_PASSWORD } = process.env;
assert.ok(WEBHOOK_SECRET && AGENT_API_KEY && DEMO_PASSWORD, "Supply the service and demo credentials via .env.");
const web = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
const api = "http://127.0.0.1:8000";
const candidateId = process.argv[2];
assert.ok(candidateId, "Pass the ID of a candidate on the seeded demo job.");

const health = await fetch(api + "/health", { headers: { "X-Api-Key": AGENT_API_KEY } });
assert.equal(health.status, 200);
const unauthenticated = await fetch(api + "/health");
assert.equal(unauthenticated.status, 401);
const jobs = await fetch(web + "/jobs", { redirect: "manual" });
assert.equal(jobs.status, 307);
assert.equal(new URL(jobs.headers.get("location"), web).pathname, "/login");

const loginPage = await fetch(web + "/login");
assert.equal(loginPage.status, 200);
assert.match(await loginPage.text(), /See the candidate/);
const csrf = await fetch(web + "/api/auth/csrf");
assert.equal(csrf.status, 200);
const { csrfToken } = await csrf.json();
const csrfCookies = csrf.headers.getSetCookie().map(cookie => cookie.split(";", 1)[0]).join("; ");
const signIn = await fetch(web + "/api/auth/callback/credentials", {
  method: "POST",
  redirect: "manual",
  headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: csrfCookies },
  body: new URLSearchParams({
    csrfToken, email: "demo@talentlens.example", password: DEMO_PASSWORD, callbackUrl: web + "/jobs",
  }),
});
assert.equal(signIn.status, 302);
const session = signIn.headers.getSetCookie()
  .map(cookie => cookie.split(";", 1)[0])
  .filter(cookie => /authjs\.session-token(?:\.\d+)?=/.test(cookie))
  .join("; ");
assert.ok(session, "Credentials sign-in should issue an Auth.js session cookie.");
const signedInJobs = await fetch(web + "/jobs", { headers: { Cookie: session } });
assert.equal(signedInJobs.status, 200);
assert.match(await signedInJobs.text(), /Platform Engineer/);

const body = JSON.stringify({
  eventId: randomUUID(), type: "stage.updated", jobId: "demo-platform-engineer",
  candidateId, status: "VALIDATING", stage: "Foundation verification",
});
const timestamp = String(Math.floor(Date.now() / 1000));
const hex = createHmac("sha256", WEBHOOK_SECRET).update(timestamp + ".").update(body).digest("hex");
const post = signature => fetch(web + "/api/internal/pipeline-events", {
  method: "POST",
  body,
  headers: { "Content-Type": "application/json", "X-Timestamp": timestamp, "X-Signature": signature },
});

assert.equal((await post("sha256=" + "0".repeat(64))).status, 401);
for (const duplicate of [false, true]) {
  const response = await post("sha256=" + hex);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { duplicate });
}
console.log("Verified authenticated health, recruiter sign-in, seeded jobs, callback signature, and idempotency.");
