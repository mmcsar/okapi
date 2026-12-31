type SearchHit = {
  url: string;
  title: string;
  source: string;
  pageUrl?: string;
};

export type FoundOkapiImage = {
  dataUrl: string;
  title: string;
  source: string;
  pageUrl?: string;
};

const SEARCH_UA =
  "OkapiAI/1.0 (https://www.okapi.cd; image search for user requests)";

const FR_EN: Record<string, string> = {
  foret: "forest",
  tropicale: "rainforest",
  marche: "market",
  ecole: "school",
  maison: "house",
  ville: "city",
  riviere: "river",
  montagne: "mountain",
  plage: "beach",
  enfant: "child",
  femme: "woman",
  homme: "man",
  voiture: "car",
};

function searchQuery(prompt: string) {
  return prompt
    .replace(/^(image fid[eè]le [àa] cette demande[^:]*:\s*)/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function tokens(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/i)
    .filter((word) => word.length >= 3);
}

function englishQuery(query: string) {
  return tokens(query)
    .map((word) => FR_EN[word] || word)
    .join(" ");
}

function hitScore(query: string, title: string) {
  const wanted = [...new Set([...tokens(query), ...tokens(englishQuery(query))])];
  const hay = tokens(title).join(" ");
  if (!wanted.length) return 0;
  return wanted.reduce((score, word) => score + (hay.includes(word) ? 2 : 0), 0);
}

async function fetchJson(url: string, timeoutMs: number) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": SEARCH_UA,
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!response.ok) return null;
  return response.json().catch(() => null);
}

async function fromWikipedia(query: string): Promise<SearchHit[]> {
  const subject = tokens(query)[0];
  if (!subject) return [];
  const hits: SearchHit[] = [];
  for (const lang of ["fr", "en"]) {
    const data = (await fetchJson(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(subject)}`,
      10_000,
    )) as {
      title?: string;
      originalimage?: { source?: string };
      thumbnail?: { source?: string };
      content_urls?: { desktop?: { page?: string } };
    } | null;
    const imageUrl = data?.originalimage?.source || data?.thumbnail?.source;
    if (!imageUrl) continue;
    hits.push({
      url: imageUrl,
      title: data?.title || subject,
      source: "Wikipedia",
      pageUrl: data?.content_urls?.desktop?.page,
    });
  }
  return hits;
}

async function fromWikimedia(query: string): Promise<SearchHit[]> {
  const url =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: query,
      gsrnamespace: "6",
      gsrlimit: "8",
      prop: "imageinfo",
      iiprop: "url|mime|size",
      iiurlwidth: "1280",
      format: "json",
    }).toString();
  const data = (await fetchJson(url, 12_000)) as {
    error?: unknown;
    query?: {
      pages?: Record<
        string,
        {
          title?: string;
          imageinfo?: Array<{
            url?: string;
            thumburl?: string;
            mime?: string;
          }>;
        }
      >;
    };
  } | null;
  if (!data || data.error) return [];
  const pages = Object.values(data.query?.pages ?? {});
  const hits: SearchHit[] = [];
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    const mime = info?.mime || "";
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(mime)) continue;
    const imageUrl = info?.thumburl || info?.url;
    if (!imageUrl) continue;
    hits.push({
      url: imageUrl,
      title: (page.title || query).replace(/^File:/i, ""),
      source: "Wikimedia Commons",
      pageUrl: info?.url,
    });
  }
  return hits;
}

async function fromOpenverse(query: string): Promise<SearchHit[]> {
  const url =
    "https://api.openverse.org/v1/images/?" +
    new URLSearchParams({
      q: query,
      page_size: "8",
      mature: "false",
    }).toString();
  const data = (await fetchJson(url, 12_000)) as {
    results?: Array<{
      url?: string;
      title?: string;
      foreign_landing_url?: string;
      provider?: string;
    }>;
  } | null;
  const hits: SearchHit[] = [];
  for (const item of data?.results ?? []) {
    if (!item.url) continue;
    hits.push({
      url: item.url,
      title: item.title || query,
      source: item.provider ? `Openverse · ${item.provider}` : "Openverse",
      pageUrl: item.foreign_landing_url,
    });
  }
  return hits;
}

async function downloadAsDataUrl(imageUrl: string, timeoutMs: number) {
  if (!/^https:\/\//i.test(imageUrl)) return null;
  const response = await fetch(imageUrl, {
    headers: { "User-Agent": SEARCH_UA, Accept: "image/*" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
    redirect: "follow",
  });
  if (!response.ok) return null;
  const mime = (response.headers.get("content-type") || "image/jpeg")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!/^image\/(jpeg|jpg|png|webp|gif)$/.test(mime)) return null;
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 2_000 || buffer.length > 4_500_000) return null;
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

/**
 * Cherche une image publique correspondant à la demande.
 * Utilisé quand la génération Okapi AI n’a plus de quota.
 */
export async function searchOkapiImage(
  prompt: string,
): Promise<FoundOkapiImage | null> {
  const query = searchQuery(prompt);
  if (query.length < 3) return null;
  const enQuery = englishQuery(query);

  const settled = await Promise.allSettled([
    fromWikipedia(query),
    fromWikimedia(enQuery || query),
    fromOpenverse(query),
    fromOpenverse(enQuery || query),
  ]);
  const hits = settled.flatMap((item) =>
    item.status === "fulfilled" ? item.value : [],
  );
  hits.sort((a, b) => hitScore(query, b.title) - hitScore(query, a.title));

  const seen = new Set<string>();
  for (const hit of hits) {
    if (seen.has(hit.url)) continue;
    seen.add(hit.url);
    if (hitScore(query, hit.title) <= 0 && hits.some((other) => hitScore(query, other.title) > 0)) {
      continue;
    }
    try {
      const dataUrl = await downloadAsDataUrl(hit.url, 15_000);
      if (!dataUrl) continue;
      return {
        dataUrl,
        title: hit.title,
        source: hit.source,
        pageUrl: hit.pageUrl,
      };
    } catch {
      /* essayer le résultat suivant */
    }
  }
  return null;
}
