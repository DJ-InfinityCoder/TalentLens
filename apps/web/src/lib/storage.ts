import { createClient } from "@supabase/supabase-js";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
const root = () => path.resolve(process.env.UPLOAD_DIR ?? "./uploads");
function objectKey(name: string) {
  if (!/^[a-f0-9-]{36}$/.test(name)) throw Error("Invalid storage identifier");
  return "resumes/" + name;
}
function bucket() {
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret)
    throw new Error("Supabase Storage configuration is incomplete");
  return createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage.from(process.env.SUPABASE_STORAGE_BUCKET || "talentlens-resumes");
}

export async function storeOriginal(name: string, data: Buffer) {
  const key = objectKey(name);
  if (process.env.SUPABASE_URL || process.env.SUPABASE_SECRET_KEY) {
    const contentType =
      data.subarray(0, 5).toString() === "%PDF-"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const { error } = await bucket().upload(key, data, {
      contentType,
      upsert: false,
    });
    if (error) throw new Error("Could not store the original in Supabase");
    return "supabase:" + name;
  }
  await mkdir(root(), { recursive: true });
  await writeFile(path.join(root(), name), data, { flag: "wx" });
  return name;
}

export async function downloadUrl(location: string) {
  if (location.startsWith("s3:"))
    throw new Error("Legacy original requires migration");
  if (!location.startsWith("supabase:")) return null;
  const { data, error } = await bucket().createSignedUrl(
    objectKey(location.slice(9)),
    3600,
  );
  if (error) throw new Error("Could not sign the original download");
  return data.signedUrl;
}

export async function deleteOriginal(location: string) {
  if (!location || location.startsWith("demo:")) return;
  if (location.startsWith("s3:"))
    throw new Error("Legacy original requires migration");
  if (location.startsWith("supabase:")) {
    const { error } = await bucket().remove([objectKey(location.slice(9))]);
    if (error) throw new Error("Could not remove the original from Supabase");
    return;
  }
  objectKey(location);
  await unlink(path.join(root(), location)).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
}

export async function readOriginal(location: string): Promise<Uint8Array<ArrayBuffer>> {
  if (location.startsWith("supabase:")) {
    const { data, error } = await bucket().download(objectKey(location.slice(9)));
    if (error) throw new Error("Original unavailable");
    return new Uint8Array(await data.arrayBuffer());
  }
  objectKey(location);
  return Uint8Array.from(await readFile(path.join(root(), location)));
}
