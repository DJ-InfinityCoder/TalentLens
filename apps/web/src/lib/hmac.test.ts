import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { validSignature } from "./hmac";

const now = 1_700_000_000_000;
const timestamp = String(now / 1000);
const body = Buffer.from('{"eventId":"test-event"}');
const secret = "test-secret";
const signature = "sha256=" + createHmac("sha256", secret)
  .update(timestamp + ".").update(body).digest("hex");

describe("pipeline callback signatures", () => {
  it("accepts a signed request within the time window", () => {
    expect(validSignature(body, timestamp, signature, secret, now)).toBe(true);
  });

  it("rejects changed content, forged timestamps, and expired signatures", () => {
    expect(validSignature(Buffer.from("{}"), timestamp, signature, secret, now)).toBe(false);
    expect(validSignature(body, String(Number(timestamp) + 1), signature, secret, now)).toBe(false);
    expect(validSignature(body, timestamp, signature, secret, now + 301_000)).toBe(false);
  });

  it("rejects missing credentials and malformed signatures", () => {
    expect(validSignature(body, timestamp, signature, undefined, now)).toBe(false);
    expect(validSignature(body, timestamp, "sha256=bad", secret, now)).toBe(false);
  });
});
