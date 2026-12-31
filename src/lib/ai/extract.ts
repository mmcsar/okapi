import { existsSync } from "fs";
import { mkdir } from "fs/promises";
import path from "path";

import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { createWorker } from "tesseract.js";

import { okapiDataDir } from "@/lib/data-dir";

export type ImportedKind = "image" | "pdf" | "word";

export type ImportedDocument = {
  name: string;
  kind: ImportedKind;
  text: string;
  imageDataUrl?: string;
};

const MAX_BYTES = 8 * 1024 * 1024;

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

async function extractPdf(buffer: Buffer) {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return cleanText(result.text || "");
  } finally {
    await parser.destroy();
  }
}

async function extractWord(buffer: Buffer) {
  const result = await mammoth.extractRawText({ buffer });
  return cleanText(result.value || "");
}

async function extractImage(buffer: Buffer) {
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
    corePath: path.join(process.cwd(), "node_modules", "tesseract.js-core"),
    workerPath: path.join(process.cwd(), "node_modules", "tesseract.js", "src", "worker-script", "node", "index.js"),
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
  if (kind === "pdf") text = await extractPdf(buffer);
  if (kind === "word") text = await extractWord(buffer);
  if (kind === "image") {
    try {
      text = await extractImage(buffer);
    } catch {
      text = "";
    }
  }

  const imageDataUrl =
    kind === "image" && buffer.length <= 1_500_000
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
