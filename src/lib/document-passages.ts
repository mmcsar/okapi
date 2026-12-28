/**
 * RAG léger sur un document joint : garder les passages liés à la question.
 */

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
    if (block.length <= 1400) {
      passages.push(block);
      continue;
    }
    for (let i = 0; i < block.length; i += 1100) {
      passages.push(block.slice(i, i + 1400).trim());
    }
  }
  return passages.length ? passages : [text.trim()];
}

export function focusDocumentText(text: string, question: string, limit = 16_000) {
  const clean = text.replace(/\0/g, "").trim();
  if (!clean) return "";
  if (clean.length <= limit) return clean;

  const queryTokens = tokens(question);
  const passages = splitPassages(clean);
  const ranked = passages
    .map((passage, index) => {
      const hay = normalize(passage);
      let score = index === 0 ? 1 : 0;
      for (const token of queryTokens) {
        if (hay.includes(token)) score += 2;
      }
      return { passage, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const picked = new Map<number, string>();
  let size = 0;
  for (const row of ranked) {
    if (row.score <= 0 && picked.size > 0) continue;
    if (size + row.passage.length > limit && picked.size > 0) continue;
    picked.set(row.index, row.passage);
    size += row.passage.length + 2;
    if (size >= limit) break;
  }

  const ordered = [...picked.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, passage]) => passage);
  const excerpt = ordered.join("\n\n").slice(0, limit);
  return `${excerpt}\n\n[Document trop long : extraits sélectionnés pour cette question, ${clean.length} caractères au total.]`;
}
