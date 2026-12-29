/**
 * Ancrage recherche — sources publiques pour réponses exactes (Conseiller).
 * Savoir : Wikipedia FR (requête reformulée + lecture de page) puis DuckDuckGo.
 * Actu : Radio Okapi + Actualite.cd, seulement si l’utilisateur demande l’actualité.
 * Pas d’invention : le modèle doit s’appuyer sur le contexte injecté.
 */

import { honestyClosing } from "@/lib/i18n";

export type ResearchSnippet = { title: string; text: string; url?: string };

export type ResearchPacket = {
  ok: boolean;
  query: string;
  snippets: ResearchSnippet[];
  note: string;
};

export type ResearchSourceLink = { title: string; url: string };

const FETCH_MS = 2_200;
const BUDGET_MS = 4_000;
const SECOND_HOP_MS = 3_500;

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

/** Énigme, calcul fermé, décision avec chiffres déjà donnés : pas Wikipedia. */
function isClosedReasoningAsk(message: string) {
  const m = normalize(message);
  if (
    /\b(dit vrai|disent vrai|qui ment|tous les deux|enigme|paradoxe|un seul dit)\b/.test(
      m,
    )
  ) {
    return true;
  }
  if (
    /\b[abc]\b/.test(m) &&
    /\b(ment|vrai|verite|verites)\b/.test(m)
  ) {
    return true;
  }
  if (
    /\d/.test(m) &&
    /\b(marge|benefice|cout total|premier mois|cdf|usd|taux|sacs?)\b/.test(m)
  ) {
    return true;
  }
  return false;
}

function expandPlaces(query: string) {
  return query
    .replace(/\bRDC\b/gi, "République démocratique du Congo")
    .replace(/\bcongo[- ]kinshasa\b/gi, "République démocratique du Congo")
    .replace(/\bUSA\b/g, "États-Unis")
    .replace(/\bUK\b/g, "Royaume-Uni");
}

/** Transforme une question en sujet cherchable (titre / plein texte Wikipedia). */
export function rewriteSearchQuery(message: string) {
  let q = expandPlaces(cleanQuery(message)).replace(/[?!.,;:]+$/g, "").trim();
  q = q.replace(
    /^(qui est|qui sont|quelle est|quel est|quelles sont|quels sont|qu['’]est[- ]ce que|c['’]est quoi|explique(?:[- ]moi)?|parle[- ]moi de|dis[- ]moi|donne[- ]moi)\s+/i,
    "",
  );
  q = q.replace(/^(la |le |les |l['’])/i, "");
  q = q.replace(/\s+/g, " ").trim();
  if (/\bcapitale\b/i.test(q) && /\br[ée]publique d[ée]mocratique du congo\b/i.test(q)) {
    return "capitale de la République démocratique du Congo";
  }
  if (/\bpr[ée]sident\b/i.test(q) && /\bfrance\b/i.test(q)) {
    return "président de la République française";
  }
  if (/\bfleuve\b/i.test(q) && /\bcongo\b/i.test(q)) {
    return "Fleuve Congo";
  }
  return q || expandPlaces(cleanQuery(message));
}

function queryTokens(query: string) {
  return normalize(query)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 4)
    .slice(0, 12);
}

function wantsFigures(query: string) {
  return /\b(population|superficie|combien|habitants)\b/i.test(query);
}

function focusExtract(text: string, query: string, limit: number) {
  const clean = text.trim();
  if (!wantsFigures(query) || clean.length <= limit) return clean.slice(0, limit);
  const paragraphs = clean.split(/\n+/).map((part) => part.trim()).filter(Boolean);
  const picked: string[] = [];
  if (paragraphs[0]) picked.push(paragraphs[0]);
  const modern = clean.match(
    /[^.!?\n]{0,120}(aujourd.?hui|actuellement).{0,80}habitants?[^.!?\n]{0,40}/i,
  );
  if (modern?.[0]) picked.push(modern[0].trim());
  for (const paragraph of paragraphs.slice(1)) {
    if (picked.join("\n\n").length >= limit) break;
    if (!/\d/.test(paragraph)) continue;
    if (!/(habitant|population|superficie|km)/i.test(paragraph)) continue;
    if (/aujourd.?hui|actuellement|million/i.test(paragraph)) picked.push(paragraph);
  }
  return [...new Set(picked)].join("\n\n").slice(0, limit);
}

function overlapScore(query: string, text: string) {
  const hay = normalize(text);
  let score = 0;
  for (const token of queryTokens(query)) {
    if (hay.includes(token)) score += 1;
  }
  return score;
}

async function fetchText(url: string, timeoutMs = FETCH_MS): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml, application/json, */*",
        "User-Agent": "OkapiBot/1.0 (+https://okapi-elf9.vercel.app; research)",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.trim() ? text : null;
  } catch {
    return null;
  }
}

async function fetchJson(url: string, timeoutMs = FETCH_MS): Promise<unknown | null> {
  const text = await fetchText(url, timeoutMs);
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function decodeEntities(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : "";
    });
}

function stripXml(s: string) {
  let text = decodeEntities(decodeEntities(s));
  text = text.replace(/<br\s*\/?>/gi, " ");
  text = text.replace(/<style[\s\S]*?<\/style>/gi, " ");
  text = text.replace(/<script[\s\S]*?<\/script>/gi, " ");
  text = text.replace(/<[^>]+>/g, " ");
  text = decodeEntities(text).replace(/<[^>]+>/g, " ");
  return text.replace(/\s+/g, " ").trim();
}

function wikiTitleScore(query: string, title: string) {
  const nq = normalize(query);
  const nt = normalize(title);
  let score = overlapScore(query, title) * 3;
  if (nt === nq) score += 24;
  if (nt.startsWith(nq) || nq.includes(nt)) score += 8;
  if (/\((album|groupe|film|chanson|homonymie|serie|série)\)/.test(nt) && !/\(/.test(nq)) {
    score -= 18;
  }
  return score;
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
  if (!data) return [] as ResearchSnippet[];

  const out: ResearchSnippet[] = [];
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

async function wikipediaOpenTitles(query: string) {
  const openUrl =
    `https://fr.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}` +
    `&limit=4&namespace=0&format=json&origin=*`;
  const opened = (await fetchJson(openUrl)) as
    | [string, string[], string[], string[]]
    | null;
  return (opened?.[1] || []).filter((title) => title.trim().length > 0);
}

async function wikipediaSearchTitles(query: string) {
  const searchUrl =
    `https://fr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}` +
    `&srlimit=5&format=json&origin=*`;
  const searched = (await fetchJson(searchUrl)) as {
    query?: { search?: Array<{ title?: string }> };
  } | null;
  return (searched?.query?.search || [])
    .map((row) => row.title?.trim() || "")
    .filter((title): title is string => title.length > 0);
}

async function wikipediaTitles(query: string, preferSearch = false) {
  if (!preferSearch) {
    const openTitles = await wikipediaOpenTitles(query);
    const best = Math.max(0, ...openTitles.map((title) => wikiTitleScore(query, title)));
    if (openTitles.length && best >= 8) return openTitles;
    const searched = await wikipediaSearchTitles(query);
    return [...new Set([...openTitles, ...searched])];
  }
  const searched = await wikipediaSearchTitles(query);
  if (searched.length) return searched;
  return wikipediaOpenTitles(query);
}

async function wikipediaExtracts(titles: string[], full = false) {
  if (!titles.length) return [] as ResearchSnippet[];
  const wanted = titles.slice(0, 3);
  const url =
    `https://fr.wikipedia.org/w/api.php?action=query&prop=extracts|info&inprop=url` +
    `&explaintext=1${full ? "" : "&exintro=1"}&exlimit=max&redirects=1` +
    `&titles=${wanted.map(encodeURIComponent).join("|")}` +
    `&format=json&origin=*`;
  const data = (await fetchJson(url)) as {
    query?: {
      pages?: Record<
        string,
        { title?: string; extract?: string; fullurl?: string; missing?: boolean }
      >;
    };
  } | null;
  const rawPages = Object.values(data?.query?.pages || {});
  const out: ResearchSnippet[] = [];
  for (const page of rawPages) {
    if (page.missing || !page.extract?.trim() || !page.title) continue;
    out.push({
      title: page.title,
      text: full
        ? focusExtract(page.extract, "population habitants", 3200)
        : page.extract.trim().slice(0, 2400),
      url: page.fullurl || `https://fr.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
    });
  }
  if (out.length) return out;

  const fallback = await Promise.all(
    wanted.map(async (title) => {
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
        url: sum.content_urls?.desktop?.page,
      } satisfies ResearchSnippet;
    }),
  );
  const snippets: ResearchSnippet[] = [...out];
  for (const page of fallback) {
    if (!page) continue;
    snippets.push({ title: page.title, text: page.text, url: page.url });
  }
  return snippets;
}

async function fromWikipediaFr(query: string, preferSearch = false) {
  const rewritten = rewriteSearchQuery(query);
  const attempts = [...new Set([rewritten, expandPlaces(cleanQuery(query)), query])];
  for (const attempt of attempts) {
    const titles = (await wikipediaTitles(attempt, preferSearch))
      .map((title) => ({ title, score: wikiTitleScore(rewritten, title) }))
      .sort((a, b) => b.score - a.score)
      .map((row) => row.title);
    if (!titles.length) continue;
    const pages = await wikipediaExtracts(
      titles,
      /\b(population|superficie|combien|habitants)\b/i.test(query),
    );
    if (!pages.length) continue;
    return pages
      .map((page) => ({
        page,
        score:
          wikiTitleScore(rewritten, page.title) +
          overlapScore(`${rewritten} ${query}`, `${page.title} ${page.text}`),
      }))
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((row) => row.page);
  }
  return [] as ResearchSnippet[];
}

async function fromNewsRss(
  feedUrl: string,
  sourceLabel: string,
  sourceHome: string,
  query: string,
  opts?: { maxItems?: number; take?: number },
) {
  const xml = await fetchText(feedUrl);
  if (!xml) return [] as ResearchSnippet[];

  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, opts?.maxItems ?? 50);
  const tokens = queryTokens(query);
  const scored: { score: number; snip: ResearchSnippet }[] = [];
  for (const m of items) {
    const block = m[1] || "";
    const title = stripXml(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
    const link = stripXml(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "");
    const desc = stripXml(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "");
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

async function fromActualiteCdRss(query: string) {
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
  if (isClosedReasoningAsk(message) && !wantsNews(message)) return false;
  if (
    /\b(redige|ecris|ecrire|draft|poste linkedin|script|discours|lettre|poeme|slogan)\b/.test(m) &&
    !wantsFactQuestion(message)
  ) {
    return false;
  }
  if (wantsNews(message) || wantsFactQuestion(message)) return true;
  if (isRdcTopic(message) && !/^(salut|bonjour|bonsoir|merci|ok|oui|non)\b/.test(m)) {
    return wantsFactQuestion(message);
  }
  return false;
}

function withBudget<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([work, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export function researchSourceLinks(packet: ResearchPacket | null | undefined): ResearchSourceLink[] {
  if (!packet?.ok) return [];
  const seen = new Set<string>();
  const links: ResearchSourceLink[] = [];
  for (const snippet of packet.snippets) {
    const url = snippet.url?.trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    links.push({ title: snippet.title.slice(0, 120), url });
    if (links.length >= 5) break;
  }
  return links;
}

export function encodeResearchSourcesHeader(packet: ResearchPacket | null | undefined) {
  const links = researchSourceLinks(packet);
  if (!links.length) return "";
  return encodeURIComponent(JSON.stringify(links));
}

function mergeSnippets(groups: ResearchSnippet[][], query: string, newsMode: boolean) {
  const seen = new Set<string>();
  const snippets: ResearchSnippet[] = [];
  for (const group of groups) {
    for (const snippet of group) {
      const key = `${snippet.title}|${snippet.text.slice(0, 80)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      snippets.push(snippet);
    }
  }
  const rewritten = rewriteSearchQuery(query);
  const ranked = snippets.map((snippet) => {
    const titleOverlap = overlapScore(newsMode ? query : `${rewritten} ${query}`, snippet.title);
    const bodyOverlap = overlapScore(newsMode ? query : `${rewritten} ${query}`, snippet.text);
    const overlap = titleOverlap + bodyOverlap;
    const score = newsMode
      ? titleOverlap * 3 + bodyOverlap + (snippet.title.startsWith("Radio Okapi") || snippet.title.startsWith("Actualite.cd") ? 0.2 : 0)
      : wikiTitleScore(rewritten, snippet.title) + overlap;
    return { snippet, overlap, score };
  });
  const newsHasMatch = newsMode && ranked.some((row) => row.overlap > 0);
  return ranked
    .filter((row) => (newsMode ? (newsHasMatch ? row.overlap > 0 : row.score > 0) : row.score >= 3))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((row) => row.snippet);
}

function researchLooksWeak(query: string, snippets: ResearchSnippet[], newsMode: boolean) {
  if (!snippets.length) return true;
  const rewritten = rewriteSearchQuery(query);
  const best = Math.max(
    0,
    ...snippets.map((snippet) =>
      newsMode
        ? overlapScore(query, `${snippet.title} ${snippet.text}`)
        : wikiTitleScore(rewritten, snippet.title) +
          overlapScore(`${rewritten} ${query}`, `${snippet.title} ${snippet.text}`),
    ),
  );
  return newsMode ? best < 1 : best < 5;
}

function followUpQueries(message: string) {
  const rewritten = rewriteSearchQuery(message);
  const tokens = queryTokens(`${rewritten} ${message}`);
  const compact = tokens.slice(0, 6).join(" ");
  const extras: string[] = [];
  if (/\bcapitale\b/i.test(message) && !/\bcapitale\b/i.test(rewritten)) {
    extras.push(`capitale ${rewritten}`);
  }
  if (/\b(president|président|premier ministre)\b/i.test(normalize(message))) {
    extras.push(rewritten);
  }
  return [...new Set([rewritten, compact, ...extras].filter((item) => item.trim().length >= 3))];
}

async function secondResearchHop(message: string, newsMode: boolean) {
  const queries = followUpQueries(message);
  const wiki = (
    await Promise.all(queries.slice(0, 2).map((query) => fromWikipediaFr(query, true)))
  ).flat();
  const news = newsMode
    ? (
        await Promise.all([
          fromRadioOkapiRss(rewriteSearchQuery(message)),
          fromActualiteCdRss(rewriteSearchQuery(message)),
        ])
      ).flat()
    : [];
  return { wiki, news };
}

/**
 * Récupère des extraits sources pour ancrer la réponse Conseiller.
 * Tour 1 : recherche rapide. Tour 2 : si la source est faible, relance en plein texte.
 */
export async function resolveResearchGrounding(message: string): Promise<ResearchPacket | null> {
  if (!wantsResearchGrounding(message)) return null;
  const query = cleanQuery(message);
  if (query.length < 3) return null;

  const shaped = rewriteSearchQuery(query);
  const newsMode = wantsNews(message);

  const sources = await withBudget(
    Promise.all([
      fromWikipediaFr(query),
      fromDuckDuckGo(shaped),
      newsMode ? fromRadioOkapiRss(query) : Promise.resolve([]),
      newsMode ? fromActualiteCdRss(query) : Promise.resolve([]),
    ]),
    BUDGET_MS,
    null,
  );

  let wiki: ResearchSnippet[] = [];
  let ddg: ResearchSnippet[] = [];
  let radio: ResearchSnippet[] = [];
  let actualite: ResearchSnippet[] = [];
  if (sources) {
    [wiki, ddg, radio, actualite] = sources;
  }

  let snippets = mergeSnippets(
    newsMode ? [radio, actualite, wiki, ddg] : [wiki, ddg],
    query,
    newsMode,
  );

  if (researchLooksWeak(query, snippets, newsMode)) {
    const hop = await withBudget(secondResearchHop(query, newsMode), SECOND_HOP_MS, {
      wiki: [] as ResearchSnippet[],
      news: [] as ResearchSnippet[],
    });
    snippets = mergeSnippets(
      newsMode ? [hop.news, snippets, hop.wiki] : [hop.wiki, snippets],
      query,
      newsMode,
    );
  }

  if (!snippets.length) {
    return {
      ok: false,
      query: shaped,
      snippets: [],
      note: "Aucune source publique n’a répondu. Ne pas inventer : dire clairement l’incertitude et proposer une source officielle à vérifier.",
    };
  }

  return {
    ok: true,
    query: shaped,
    snippets,
    note: "Sources publiques (Wikipedia / presse / DuckDuckGo) — s’appuyer uniquement sur ces extraits pour les faits.",
  };
}

/** Bloc système pour /api/chat. */
export function researchGroundingSystemBlock(
  packet: ResearchPacket,
  language?: string | null,
  showProof = false,
): string {
  const closing = honestyClosing(language);
  if (!packet.ok || !packet.snippets.length) {
    return `

RESEARCH GROUNDING: no reliable public source found for « ${packet.query} ».
HARD RULE: do NOT invent facts, dates, names, numbers, or news.
Say you cannot confirm from a reliable source right now; invite verification on a primary or official source.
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
- ${
    showProof
      ? "The user asked for the proof. After the fact, give a short proof and cite 1 source URL from the excerpts when one is present."
      : "Do NOT cite a source URL, do NOT write « Preuve », and do NOT say « l’extrait indique ». Answer the fact only. Proof only if the user asks for it."
  }
- « à vérifier » only for a precise point that is absent from the excerpts above. Do not use it for a fact the excerpts already give.
- Do NOT end with « ${closing} » when the excerpts answer the question.
- ${rdc ? "RDC topic: Radio Okapi / Actualite.cd / official sites are valid citations when they appear above." : "This is not an RDC topic. Do not reframe the answer as Congolese news."}
- Explain in the user’s preferred language (see LANGUAGE). Never invent a fact that is not in the excerpts.`;
}
