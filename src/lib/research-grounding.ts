/**
 * Ancrage recherche — sources publiques pour réponses exactes (Conseiller).
 * Priorité RDC : Radio Okapi + Actualite.cd + Wikipedia FR + DuckDuckGo.
 * Pas d’invention : le modèle doit s’appuyer sur le contexte injecté.
 */

import { honestyClosing } from "@/lib/i18n";

export type ResearchPacket = {
  ok: boolean;
  query: string;
  snippets: { title: string; text: string; url?: string }[];
  note: string;
};

function cleanQuery(q: string) {
  return q
    .trim()
    .replace(/^(okapi[,:]?\s*)/i, "")
    .replace(/^(s['’]il te pla[iî]t[,:]?\s*)/i, "")
    .slice(0, 200);
}

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, " ");
}

function isRdcTopic(message: string) {
  return /\b(rdc|congo|kinshasa|katanga|haut[- ]?katanga|lualaba|lubumbashi|goma|bukavu|kisangani|mbuji[- ]?mayi|kolwezi|matadi|kananga|bandundu|ituri|nord[- ]?kivu|sud[- ]?kivu|kasai|congola|congolais)\b/i.test(
    normalize(message),
  );
}

function wantsNews(message: string) {
  return /\b(dernieres? nouvelles?|actu(alite)?s?|ce qui se passe|breaking|aujourd hui|en ce moment|info du jour)\b/i.test(
    normalize(message),
  );
}

function wantsFactQuestion(message: string) {
  const m = normalize(message);
  return /\b(qui|quel|quelle|quels|quelles|combien|quand|ou|pourquoi|comment|c est quoi|quest[- ]ce|explique|recherche|renseigne|inform|difference|defini|definition|histoire de|capitale|population|superficie|gouverneur|ministre|president|maire)\b/.test(
    m,
  );
}

/** Oriente la requête vers le contexte RDC sans inventer de faits. */
function shapeQuery(query: string) {
  const n = normalize(query);
  if (isRdcTopic(query)) {
    if (!/\b(rdc|republique democratique|congo)\b/.test(n)) {
      return `${query} RDC`;
    }
  }
  return query;
}

async function fetchText(
  url: string,
  timeoutMs = 1_600,
): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml, */*",
        "User-Agent": "OkapiBot/1.0 (+https://okapi-elf9.vercel.app; research)",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function fetchJson(
  url: string,
  timeoutMs = 1_600,
): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: "application/json",
        "User-Agent": "OkapiBot/1.0 (+https://okapi-elf9.vercel.app; research)",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function stripXml(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function ddgAnswerText(answer: unknown): string {
  if (typeof answer === "string") return answer.trim();
  if (answer && typeof answer === "object") {
    const o = answer as { Text?: string; text?: string; result?: string };
    return (o.Text || o.text || o.result || "").trim();
  }
  return "";
}

async function fromDuckDuckGo(query: string) {
  const url =
    `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}` +
    `&format=json&no_html=1&no_redirect=1&skip_disambig=1&t=okapi`;
  const data = (await fetchJson(url)) as {
    AbstractText?: string;
    AbstractURL?: string;
    AbstractSource?: string;
    Heading?: string;
    Answer?: string | { Text?: string; text?: string; result?: string };
    Definition?: string;
    DefinitionURL?: string;
    RelatedTopics?: Array<{ Text?: string; FirstURL?: string } | string>;
  } | null;
  if (!data) return [] as ResearchPacket["snippets"];

  const out: ResearchPacket["snippets"] = [];
  const answer = ddgAnswerText(data.Answer);
  if (answer) {
    out.push({
      title: data.Heading || "Réponse courte",
      text: answer.slice(0, 1200),
      url: data.AbstractURL,
    });
  }
  if (data.AbstractText?.trim()) {
    out.push({
      title: data.Heading || data.AbstractSource || "Résumé",
      text: data.AbstractText.trim().slice(0, 1800),
      url: data.AbstractURL,
    });
  }
  if (data.Definition?.trim()) {
    out.push({
      title: "Définition",
      text: data.Definition.trim().slice(0, 800),
      url: data.DefinitionURL,
    });
  }
  for (const rel of data.RelatedTopics || []) {
    if (out.length >= 4) break;
    if (!rel || typeof rel === "string") continue;
    if (rel.Text?.trim()) {
      out.push({
        title: "Sujet lié",
        text: rel.Text.trim().slice(0, 400),
        url: rel.FirstURL,
      });
    }
  }
  return out;
}

async function fromWikipediaFr(query: string) {
  const searchUrl =
    `https://fr.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}` +
    `&limit=3&namespace=0&format=json&origin=*`;
  const search = (await fetchJson(searchUrl)) as
    | [string, string[], string[], string[]]
    | null;
  const titles = search?.[1] || [];
  const pageUrls = search?.[3] || [];
  if (!titles.length) return [] as ResearchPacket["snippets"];

  const pages = await Promise.all(
    titles.slice(0, 2).map(async (title, i) => {
      const pageUrl = pageUrls[i];
      const sumUrl = `https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
      const sum = (await fetchJson(sumUrl)) as {
        title?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      } | null;
      if (!sum?.extract?.trim()) return null;
      return {
        title: sum.title || title,
        text: sum.extract.trim().slice(0, 2000),
        url: sum.content_urls?.desktop?.page || pageUrl,
      };
    }),
  );
  return pages.filter((page): page is NonNullable<typeof page> => Boolean(page));
}

/** Parse un fil RSS générique → snippets scorés vs query. */
async function fromNewsRss(
  feedUrl: string,
  sourceLabel: string,
  sourceHome: string,
  query: string,
  opts?: { maxItems?: number; take?: number },
) {
  const xml = await fetchText(feedUrl);
  if (!xml) return [] as ResearchPacket["snippets"];

  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(
    0,
    opts?.maxItems ?? 50,
  );
  const tokens = normalize(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4)
    .slice(0, 10);

  const scored: { score: number; snip: ResearchPacket["snippets"][0] }[] = [];
  for (const m of items) {
    const block = m[1] || "";
    const title = stripXml(
      block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "",
    );
    const link = stripXml(
      block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "",
    );
    const desc = stripXml(
      block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "",
    );
    if (!title) continue;
    const hay = normalize(`${title} ${desc}`);
    let score = 0;
    for (const t of tokens) {
      if (hay.includes(t)) score += 1;
    }
    if (score === 0 && wantsNews(query)) score = 0.25;
    if (score <= 0) continue;
    scored.push({
      score,
      snip: {
        title: `${sourceLabel} — ${title}`,
        text: (desc || title).slice(0, 1000),
        url: link || sourceHome,
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, opts?.take ?? 3).map((s) => s.snip);
}

async function fromRadioOkapiRss(query: string) {
  return fromNewsRss(
    "https://feeds.feedburner.com/radiookapi/actu?format=xml",
    "Radio Okapi",
    "https://www.radiookapi.net/",
    query,
    { take: 3 },
  );
}

/** Actualite.cd — 2e source presse RDC (souvent plus de titres nationaux). */
async function fromActualiteCdRss(query: string) {
  // Flux WordPress standard ; si down, on retourne [] sans bloquer.
  return fromNewsRss(
    "https://actualite.cd/feed",
    "Actualite.cd",
    "https://actualite.cd/",
    query,
    { take: 3 },
  );
}

/**
 * Questions de recherche / faits.
 * Lieu RDC seul (« bonjour Kinshasa ») ≠ recherche — il faut question, actu ou verbe de fait.
 */
export function wantsResearchGrounding(message: string): boolean {
  const m = normalize(message);
  if (m.length < 8) return false;
  if (
    /\b(redige|ecris|ecrire|draft|poste linkedin|script|discours|lettre|poeme|slogan)\b/.test(
      m,
    ) &&
    !wantsFactQuestion(message)
  ) {
    return false;
  }
  if (wantsNews(message) || wantsFactQuestion(message)) return true;
  // Lieu RDC + intention informative (pas salutation seule)
  if (isRdcTopic(message) && !/^(salut|bonjour|bonsoir|merci|ok|oui|non)\b/.test(m)) {
    return wantsFactQuestion(message) || m.length >= 24;
  }
  return false;
}

/** Coupe l’attente : si les sources traînent, le modèle répond sans elles. */
function withBudget<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Récupère des extraits sources pour ancrer la réponse Conseiller.
 */
export async function resolveResearchGrounding(
  message: string,
): Promise<ResearchPacket | null> {
  if (!wantsResearchGrounding(message)) return null;
  const query = cleanQuery(message);
  if (query.length < 3) return null;

  const shaped = shapeQuery(query);
  const newsMode = wantsNews(message) || isRdcTopic(message);

  // Le chat ne doit pas rester muet pendant qu’une source est lente.
  const sources = await withBudget(
    Promise.all([
      fromDuckDuckGo(shaped),
      fromWikipediaFr(shaped),
      newsMode ? fromRadioOkapiRss(query) : Promise.resolve([]),
      newsMode ? fromActualiteCdRss(query) : Promise.resolve([]),
    ]),
    2_800,
    null,
  );
  if (!sources) return null;
  const [ddg, wiki, radio, actualite] = sources;

  const seen = new Set<string>();
  const snippets: ResearchPacket["snippets"] = [];
  // Actu RDC d’abord, puis encyclopédie / DDG
  const ordered = newsMode
    ? [...radio, ...actualite, ...wiki, ...ddg]
    : [...wiki, ...ddg, ...radio, ...actualite];
  for (const s of ordered) {
    const key = s.text.slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    snippets.push(s);
    if (snippets.length >= 10) break;
  }

  if (!snippets.length) {
    return {
      ok: false,
      query: shaped,
      snippets: [],
      note: "Aucune source publique n’a répondu. Ne pas inventer : dire clairement l’incertitude et proposer Radio Okapi / Actualite.cd / sites .gouv.cd.",
    };
  }

  return {
    ok: true,
    query: shaped,
    snippets,
    note: "Sources publiques (presse RDC / Wikipedia / DuckDuckGo) — s’appuyer uniquement sur ces extraits pour les faits.",
  };
}

/** Bloc système pour /api/chat. */
export function researchGroundingSystemBlock(
  packet: ResearchPacket,
  language?: string | null,
): string {
  const closing = honestyClosing(language);
  if (!packet.ok || !packet.snippets.length) {
    return `

RESEARCH GROUNDING: no reliable public source found for « ${packet.query} ».
HARD RULE: do NOT invent facts, dates, names, numbers, or news.
Say you cannot confirm from a reliable source right now; invite verification on Radio Okapi, Actualite.cd or official .gouv.cd sites.
Reply in the user’s language. End with: « ${closing} ».`;
  }

  const lines = packet.snippets
    .map((s, i) => {
      const u = s.url ? ` (${s.url})` : "";
      return `[${i + 1}] ${s.title}${u}\n${s.text}`;
    })
    .join("\n\n");

  const rdc = isRdcTopic(packet.query);
  return `

RESEARCH GROUNDING (verified public excerpts — these were FOUND):
Query: ${packet.query}
${lines}

CONFIDENCE (non-negotiable when an excerpt answers the question):
- First sentence = the fact, stated as established. No doubt, no « je ne suis pas sûr », « à vérifier », « il semblerait », « je ne peux pas confirmer », « peut-être ».
- International questions (countries, capitals, institutions, leaders, figures outside the DRC): answer from these excerpts with the same certainty. Do not send the user to Radio Okapi, Actualite.cd or a .gouv.cd site.
- Cite 1 source URL from the excerpts when one is present.
- « à vérifier » only for a precise point that is absent from the excerpts above. Do not use it for a fact the excerpts already give.
- Do NOT end with « ${closing} » when the excerpts answer the question.
- ${rdc ? "RDC topic: Radio Okapi / Actualite.cd / official sites are valid citations when they appear above." : "This is not an RDC topic. Do not reframe the answer as Congolese news."}
- Explain in the user’s preferred language (see LANGUAGE). Never invent a fact that is not in the excerpts.`;
}
