import { existsSync } from "fs";
import { mkdir } from "fs/promises";
import path from "path";

import { okapiDataDir } from "@/lib/data-dir";

export type ImportedKind = "image" | "pdf" | "word";

export type ImportedDocument = {
  name: string;
  kind: ImportedKind;
  text: string;
  imageDataUrl?: string;
};

const MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_DATA_URL_MAX = 1_500_000;

function kindFromFile(file: File): ImportedKind | null {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/.test(name)) return "image";
  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    name.endsWith(".docx") ||
    type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "word";
  }
  return null;
}

function cleanText(text: string) {
  return text
    .replace(/\u0000/g, "")
    .replace(/-- \d+ of \d+ --/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function serverlessRuntime() {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

async function extractPdf(buffer: Buffer) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const extracted = await extractText(pdf, { mergePages: true });
  const text = Array.isArray(extracted.text) ? extracted.text.join("\n\n") : extracted.text;
  return cleanText(text || "");
}

async function extractWord(buffer: Buffer) {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return cleanText(result.value || "");
}

async function extractImage(buffer: Buffer) {
  const { createWorker } = await import("tesseract.js");
  const tessdata = okapiDataDir("tesseract");
  try {
    await mkdir(tessdata, { recursive: true });
  } catch {
    // Cache OCR indisponible : Tesseract peut quand même lire l'image.
  }
  const localLang = existsSync(path.join(tessdata, "fra.traineddata.gz")) || existsSync(path.join(tessdata, "fra.traineddata"));
  const worker = await createWorker("fra", 1, {
    ...(localLang ? { langPath: tessdata, gzip: existsSync(path.join(tessdata, "fra.traineddata.gz")) } : {}),
    cachePath: tessdata,
    logger: () => undefined,
    errorHandler: () => undefined,
  });
  try {
    const result = await worker.recognize(buffer);
    return cleanText(result.data.text || "");
  } finally {
    await worker.terminate();
  }
}

export async function extractImportedFile(file: File): Promise<ImportedDocument> {
  if (file.size > MAX_BYTES) {
    throw new Error("Le fichier dépasse 8 Mo.");
  }
  const kind = kindFromFile(file);
  if (!kind) {
    throw new Error("Format accepté : image, PDF ou Word (.docx).");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let text = "";
  if (kind === "pdf") {
    try {
      text = await extractPdf(buffer);
    } catch {
      throw new Error("Je n'ai pas pu lire ce PDF. Réessaie, ou photographie les pages.");
    }
  }
  if (kind === "word") {
    try {
      text = await extractWord(buffer);
    } catch {
      throw new Error("Je n'ai pas pu lire ce fichier Word. Enregistre-le en .docx, puis réessaie.");
    }
  }
  if (kind === "image" && !serverlessRuntime()) {
    try {
      text = await extractImage(buffer);
    } catch {
      text = "";
    }
  }

  const imageDataUrl =
    kind === "image" && buffer.length <= IMAGE_DATA_URL_MAX
      ? `data:${file.type || "image/jpeg"};base64,${buffer.toString("base64")}`
      : undefined;

  if (!text && !imageDataUrl) {
    throw new Error("Je n'ai pas pu lire ce fichier. Essaie une photo plus nette, un PDF texte ou un Word .docx.");
  }

  return {
    name: file.name,
    kind,
    text: text || "Image importée. Lis le contenu visuel et explique-le en détail.",
    imageDataUrl,
  };
}
