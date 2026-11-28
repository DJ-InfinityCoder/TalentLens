import { createHash } from "node:crypto";
/** Bottom-k sketch of word shingles. Comparison stays within one job. */
export function fingerprint(text: string) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const hashes = new Set<string>();
  for (let i = 0; i + 4 < words.length; i++)
    hashes.add(
      createHash("sha256")
        .update(words.slice(i, i + 5).join(" "))
        .digest("hex")
        .slice(0, 12),
    );
  return [...hashes].sort().slice(0, 100);
}
export function similarity(a: string[], b: string[]) {
  if (a.length < 10 || b.length < 10) return 0;
  const aa = new Set(a),
    bb = new Set(b);
  const union = [...new Set([...a, ...b])].sort().slice(0, 100);
  return union.filter((x) => aa.has(x) && bb.has(x)).length / union.length;
}
