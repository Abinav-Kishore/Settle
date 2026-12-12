import fs from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "./db";

/**
 * Document storage service.
 *
 * Default driver: private files on the server's data volume, outside `public/`,
 * served only through an authenticated route that checks ownership.
 *
 * Set STORAGE_DRIVER=s3 with STORAGE_S3_BUCKET / AWS_REGION to use a private
 * Amazon S3 bucket (public access blocked, presigned downloads). Keys are
 * identical in both drivers, so switching does not change business logic.
 */

export type StorageDriver = {
  name: "local" | "s3";
  put(key: string, bytes: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  /** A short-lived download URL, when the driver supports direct download. */
  presignGet?(key: string): Promise<string>;
};

const uploadsDir = path.join(DATA_DIR, "uploads");

function safeKey(key: string): string {
  const normalized = key.replace(/\\/g, "/");
  if (normalized.includes("..") || normalized.startsWith("/")) {
    throw new Error("Invalid storage key");
  }
  return normalized;
}

const localDriver: StorageDriver = {
  name: "local",
  async put(key, bytes) {
    const target = path.join(uploadsDir, safeKey(key));
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
  },
  async get(key) {
    return fs.readFile(path.join(uploadsDir, safeKey(key)));
  },
  async delete(key) {
    await fs.rm(path.join(uploadsDir, safeKey(key)), { force: true });
  },
};

function makeS3Driver(): StorageDriver {
  const bucket = process.env.STORAGE_S3_BUCKET;
  const region = process.env.AWS_REGION;
  if (!bucket || !region) {
    throw new Error(
      "STORAGE_DRIVER=s3 requires STORAGE_S3_BUCKET and AWS_REGION. No cloud resources were created."
    );
  }
  const client = async () => {
    const { S3Client } = await import("@aws-sdk/client-s3");
    return new S3Client({ region });
  };
  return {
    name: "s3",
    async put(key, bytes, contentType) {
      const { PutObjectCommand } = await import("@aws-sdk/client-s3");
      await (await client()).send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: safeKey(key),
          Body: bytes,
          ContentType: contentType,
          ServerSideEncryption: "AES256",
        })
      );
    },
    async get(key) {
      const { GetObjectCommand } = await import("@aws-sdk/client-s3");
      const res = await (await client()).send(
        new GetObjectCommand({ Bucket: bucket, Key: safeKey(key) })
      );
      const bytes = await res.Body?.transformToByteArray();
      if (!bytes) throw new Error("Empty object body");
      return Buffer.from(bytes);
    },
    async delete(key) {
      const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
      await (await client()).send(
        new DeleteObjectCommand({ Bucket: bucket, Key: safeKey(key) })
      );
    },
    async presignGet(key) {
      const { GetObjectCommand } = await import("@aws-sdk/client-s3");
      const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
      return getSignedUrl(await client(), new GetObjectCommand({ Bucket: bucket, Key: safeKey(key) }), {
        expiresIn: 300,
      });
    },
  };
}

export const storage: StorageDriver =
  process.env.STORAGE_DRIVER === "s3" ? makeS3Driver() : localDriver;

export function buildStorageKey(userId: string, scope: "invoices" | "cases" | "evidence" | "packages", filename: string): string {
  const ext = path.extname(filename).slice(0, 10).replace(/[^.a-zA-Z0-9]/g, "");
  const base = path
    .basename(filename, path.extname(filename))
    .replace(/[^a-zA-Z0-9-_]/g, "-")
    .slice(0, 60);
  return `${userId}/${scope}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}${ext}`;
}
