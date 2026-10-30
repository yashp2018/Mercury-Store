import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Tx } from "@/lib/db";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export type FileOwner = "MEMBER" | "OUTLET" | "ADMIN" | "PUBLIC";

export class UploadError extends Error {}

function sniff(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.length >= 4 && buf.subarray(0, 4).toString() === "%PDF") return "application/pdf";
  return null;
}

function driver(): "local" | "s3" {
  return process.env.STORAGE_DRIVER === "s3" ? "s3" : "local";
}

function localRoot() {
  // Uploaded files live outside the build: tell the bundler not to trace this folder.
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_LOCAL_DIR ?? "./storage");
}

async function s3() {
  const { S3Client } = await import("@aws-sdk/client-s3");
  return new S3Client({
    region: process.env.S3_REGION ?? "ap-south-1",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: Boolean(process.env.S3_ENDPOINT),
    credentials:
      process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
        : undefined,
  });
}

/** Validate and store an uploaded file. Returns the file id, or null when no file was chosen. */
export async function saveUpload(
  tx: Tx,
  file: File | null | undefined,
  meta: { ownerType: FileOwner; ownerId: number | null; purpose: string; allowPdf?: boolean },
): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("Files must be 5 MB or smaller.");
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type || !ALLOWED[type] || (type === "application/pdf" && meta.allowPdf === false))
    throw new UploadError("Upload a JPG, PNG, WebP or PDF file.");
  const now = new Date();
  const id = crypto.randomUUID();
  const key = `${meta.purpose}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${id}.${ALLOWED[type]}`;
  if (driver() === "s3") {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await s3()).send(
      new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: buf, ContentType: type, ServerSideEncryption: "AES256" }),
    );
  } else {
    const full = path.join(/*turbopackIgnore: true*/ localRoot(), key);
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ full, buf, { mode: 0o600 });
  }
  await tx.q(
    `insert into files (id, owner_type, owner_id, purpose, storage_key, mime_type, size_bytes, original_name)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, meta.ownerType, meta.ownerId, meta.purpose, key, type, buf.length, file.name?.slice(0, 200) ?? null],
  );
  return id;
}

/** Store bytes produced by the system (seed images, generated documents). */
export async function saveBuffer(
  tx: Tx,
  buf: Buffer,
  type: string,
  meta: { ownerType: FileOwner; ownerId: number | null; purpose: string; name?: string },
): Promise<string> {
  const id = crypto.randomUUID();
  const key = `${meta.purpose}/${id}.${ALLOWED[type] ?? "bin"}`;
  if (driver() === "s3") {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    await (await s3()).send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: buf, ContentType: type }));
  } else {
    const full = path.join(/*turbopackIgnore: true*/ localRoot(), key);
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(full), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ full, buf, { mode: 0o600 });
  }
  await tx.q(
    `insert into files (id, owner_type, owner_id, purpose, storage_key, mime_type, size_bytes, original_name)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, meta.ownerType, meta.ownerId, meta.purpose, key, type, buf.length, meta.name ?? null],
  );
  return id;
}

export type FileRow = { id: string; owner_type: FileOwner; owner_id: number | null; purpose: string; storage_key: string; mime_type: string; original_name: string | null };

/** Local driver: the bytes. S3 driver: a 5-minute signed URL. */
export async function openFile(row: FileRow): Promise<{ kind: "bytes"; body: Buffer } | { kind: "url"; url: string }> {
  if (driver() === "s3") {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const url = await getSignedUrl(await s3(), new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: row.storage_key }), { expiresIn: 300 });
    return { kind: "url", url };
  }
  const full = path.join(/*turbopackIgnore: true*/ localRoot(), row.storage_key);
  if (!full.startsWith(localRoot())) throw new Error("Invalid path");
  return { kind: "bytes", body: await fs.readFile(/*turbopackIgnore: true*/ full) };
}
