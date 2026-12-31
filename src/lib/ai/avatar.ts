import { mkdir, readdir, readFile, stat, unlink, writeFile } from "fs/promises";
import path from "path";

import { okapiDataDir } from "@/lib/data-dir";
import { supabaseAdmin, supabaseConfigured } from "@/lib/funza-supabase/admin";

function avatarDir() {
  return okapiDataDir("avatars");
}
const MAX_BYTES = 1_500_000;

const TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

type AvatarExt = (typeof TYPES)[keyof typeof TYPES];

function extFromBytes(bytes: Uint8Array): AvatarExt | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

function mimeFromExt(ext: AvatarExt) {
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return "image/jpeg";
}

async function avatarFiles(accountId: string) {
  try {
    const files = await readdir(avatarDir());
    return files.filter((file) => file.startsWith(`${accountId}.`));
  } catch {
    return [];
  }
}

export async function avatarMeta(accountId: string) {
  if (supabaseConfigured()) {
    const { data, error } = await supabaseAdmin().from("funza_ai_avatars").select("mime, updated_at").eq("user_id", accountId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return {
      mime: data.mime as string,
      updatedAt: String(new Date(data.updated_at as string).getTime()),
    };
  }

  const files = await avatarFiles(accountId);
  const file = files[0];
  if (!file) return null;
  const ext = file.split(".").pop() as AvatarExt | undefined;
  if (!ext || !["jpg", "png", "webp"].includes(ext)) return null;
  const filePath = path.join(avatarDir(), file);
  const info = await stat(filePath);
  return {
    path: filePath,
    mime: mimeFromExt(ext),
    updatedAt: String(info.mtimeMs),
  };
}

export async function readAvatar(accountId: string) {
  if (supabaseConfigured()) {
    const { data, error } = await supabaseAdmin().from("funza_ai_avatars").select("mime, data").eq("user_id", accountId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data?.data) return null;
    return { bytes: Buffer.from(data.data as string, "base64"), mime: data.mime as string };
  }

  const meta = await avatarMeta(accountId);
  if (!meta || !("path" in meta) || !meta.path) return null;
  const bytes = await readFile(path.join(avatarDir(), path.basename(meta.path)));
  return { bytes, mime: meta.mime };
}

export async function saveAvatar(accountId: string, input: Blob) {
  if (input.size <= 0 || input.size > MAX_BYTES) {
    throw new Error("La photo doit faire moins de 1,5 Mo.");
  }
  const bytes = new Uint8Array(await input.arrayBuffer());
  const ext = extFromBytes(bytes);
  if (!ext) {
    throw new Error("Choisis une photo JPG, PNG ou WebP.");
  }

  if (supabaseConfigured()) {
    const { error } = await supabaseAdmin().from("funza_ai_avatars").upsert({
      user_id: accountId,
      mime: mimeFromExt(ext),
      data: Buffer.from(bytes).toString("base64"),
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return;
  }

  const dir = avatarDir();
  await mkdir(dir, { recursive: true });
  const previous = await avatarFiles(accountId);
  await Promise.all(previous.map((file) => unlink(path.join(dir, file)).catch(() => undefined)));
  await writeFile(path.join(dir, `${accountId}.${ext}`), bytes);
}

export async function presentAccount<T extends { id: string }>(account: T) {
  const meta = await avatarMeta(account.id);
  return {
    ...account,
    hasPhoto: Boolean(meta),
    photoUpdatedAt: meta?.updatedAt ?? null,
  };
}

export function isAllowedAvatarType(type: string) {
  return type in TYPES || type === "image/jpg";
}
