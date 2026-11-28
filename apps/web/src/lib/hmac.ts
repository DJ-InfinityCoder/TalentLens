import { createHmac, timingSafeEqual } from "node:crypto";

export function validSignature(body: Buffer, timestamp: string | null, signature: string | null,
  secret: string | undefined, now = Date.now()) {
  if (!secret || !timestamp || !/^\d{10}$/.test(timestamp) ||
      !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  if (Math.abs(now - Number(timestamp) * 1000) > 300_000) return false;

  const expected = createHmac("sha256", secret).update(timestamp + ".").update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"));
}
