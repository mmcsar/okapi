/** Coffre documentaire — recherche par passages, citations, types métier. */

export const VAULT_KINDS = [
  "contrat",
  "facture",
  "rapport",
  "juridique",
  "procedure",
  "correspondance",
  "autre",
] as const;

export type VaultKind = (typeof VAULT_KINDS)[number];

export const VAULT_KIND_LABEL: Record<VaultKind, string> = {
  contrat: "Contrat",
  facture: "Facture",
  rapport: "Rapport",
  juridique: "Juridique",
  procedure: "Procédure",
  correspondance: "Correspondance",
  autre: "Autre",
};

export const VAULT_MAX_DOCS = 40;
export const VAULT_MAX_CHARS = 80_000;

export type VaultDocMeta = {
  id: string;
  title: string;
  kind: VaultKind;
  file_name: string;
  mime_type: string;
  char_count: number;
  created_at: string;
};

export type VaultDocBody = VaultDocMeta & {
  body_text: string;
};

export type VaultHit = {
  docId: string;
  title: string;
  kind: VaultKind;
  excerpt: string;
  score: number;
};

export function isVaultKind(value: string): value is VaultKind {
  return (VAULT_KINDS as readonly string[]).includes(value);
}

export function normalizeVaultKind(value: string | null | undefined): VaultKind {
  const raw = (value || "").trim().toLowerCase();
  return isVaultKind(raw) ? raw : "autre";
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ");
}

function tokens(text: string) {
  return normalize(text)
    .split(/\s+/)
    .filter((token) => token.length >= 4);
}

function splitPassages(text: string) {
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  const passages: string[] = [];
  for (const block of blocks) {
    if (block.length <= 1200) {
      passages.push(block);
      continue;
    }
    for (let i = 0; i < block.length; i += 900) {
      passages.push(block.slice(i, i + 1200).trim());
    }
  }
  return passages.length ? passages : [text.trim()];
}

export function searchVaultDocuments(
  docs: Array<Pick<VaultDocBody, "id" | "title" | "kind" | "body_text">>,
  question: string,
  opts?: { maxHits?: number; maxChars?: number },
): VaultHit[] {
  const queryTokens = tokens(question);
  const maxHits = opts?.maxHits ?? 8;
  const maxChars = opts?.maxChars ?? 12_000;
  const ranked: VaultHit[] = [];

  for (const doc of docs) {
    const titleHay = normalize(`${doc.title} ${doc.kind}`);
    const passages = splitPassages(doc.body_text || "");
    for (const passage of passages) {
      const hay = normalize(passage);
      let score = 0;
      for (const token of queryTokens) {
        if (hay.includes(token)) score += 2;
        if (titleHay.includes(token)) score += 1;
      }
      if (score <= 0) continue;
      ranked.push({
        docId: doc.id,
        title: doc.title,
        kind: doc.kind,
        excerpt: passage,
        score,
      });
    }
  }

  ranked.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "fr"));
  const picked: VaultHit[] = [];
  let size = 0;
  for (const hit of ranked) {
    if (picked.length >= maxHits) break;
    if (size + hit.excerpt.length > maxChars && picked.length > 0) continue;
    picked.push(hit);
    size += hit.excerpt.length + 2;
  }
  return picked;
}

export function vaultGroundingBlock(hits: VaultHit[]) {
  if (!hits.length) return "";
  const body = hits
    .map(
      (hit, index) =>
        `[${index + 1}] ${hit.title} (${VAULT_KIND_LABEL[hit.kind]})\n${hit.excerpt}`,
    )
    .join("\n\n");
  return `COFFRE DOCUMENTAIRE OKAPI — extraits internes de l’utilisateur.
Réponds à partir de ces extraits s’ils concernent la question.
Cite le titre du document. N’invente aucune clause, montant ou date absente.
Si les extraits ne suffisent pas, dis-le clairement.

${body}`;
}

export function missingVaultTable(message: string) {
  return /vault_documents|does not exist|Could not find the table/i.test(message);
}
