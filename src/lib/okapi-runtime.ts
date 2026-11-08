import { htmlHasToolLeak, readableLeakText } from "@/lib/fullstack";

/** Preview sécurisée : runtime sans JWT — bridge postMessage vers le parent Okapi. */

export const OKAPI_RUNTIME_MARKER = "data-okapi-runtime";

/** Iframe owner Preview — PAS allow-same-origin (bloque vol localStorage/session). */
export const OKAPI_PREVIEW_SANDBOX = "allow-scripts allow-forms";

/** Partage public : scripts OK pour l’app, jamais same-origin. */
export const OKAPI_PUBLIC_SANDBOX = "allow-scripts allow-forms";

export const OKAPI_MSG_SOURCE_PREVIEW = "okapi-preview";
export const OKAPI_MSG_SOURCE_HOST = "okapi-host";

export type OkapiPreviewApiOp = "list" | "create" | "update" | "remove";

export type OkapiPreviewApiRequest = {
  source: typeof OKAPI_MSG_SOURCE_PREVIEW;
  type: "okapi:api";
  id: string;
  op: OkapiPreviewApiOp;
  collection?: string;
  recordId?: string;
  data?: Record<string, unknown>;
};

export type OkapiPreviewApiResponse = {
  source: typeof OKAPI_MSG_SOURCE_HOST;
  type: "okapi:api:result";
  id: string;
  ok: boolean;
  result?: unknown;
  error?: string;
};

export type OkapiMemExportRequest = {
  source: typeof OKAPI_MSG_SOURCE_HOST;
  type: "okapi:mem:export";
  id: string;
};

export type OkapiMemDumpResponse = {
  source: typeof OKAPI_MSG_SOURCE_PREVIEW;
  type: "okapi:mem:dump";
  id: string;
  mem: Record<string, Record<string, unknown>[]>;
};

/** Retire scripts runtime / tokens accidentels avant save ou partage public. */
export function stripOkapiRuntime(html: string): string {
  if (!html) return html;
  let out = html.replace(
    /<(script|style)[^>]*data-okapi-runtime="1"[^>]*>[\s\S]*?<\/\1>/gi,
    "",
  );
  // Filet : ancien runtime avec TOKEN en clair
  out = out.replace(
    /var\s+TOKEN\s*=\s*["'][^"']*["']\s*;?/g,
    'var TOKEN="";',
  );
  out = out.replace(
    /Authorization["']?\s*:\s*["']Bearer\s+[^"']+["']/gi,
    'Authorization:""',
  );
  return out;
}

/**
 * Runtime injecté dans srcDoc — AUCUN JWT.
 * Les appels data passent par postMessage → parent (authFetch).
 * Sans projectId : mémoire locale Preview (tableaux utilisables tout de suite).
 * list/create renvoient des lignes plates { id, ...champs } (pas { data: {...} }).
 */
export function buildOkapiRuntimeScript(opts: {
  projectId: string | null;
  parentOrigin: string;
}): string {
  const projectId = opts.projectId || "";
  const parentOrigin = opts.parentOrigin || "";

  return `<script ${OKAPI_RUNTIME_MARKER}="1">
(function(){
  function memStore() {
    var data = Object.create(null);
    return {
      getItem: function (k) {
        k = String(k);
        return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null;
      },
      setItem: function (k, v) { data[String(k)] = String(v); },
      removeItem: function (k) { delete data[String(k)]; },
      clear: function () { data = Object.create(null); },
      key: function (i) { return Object.keys(data)[i] || null; },
      get length() { return Object.keys(data).length; }
    };
  }
  window.__okapiLocal = memStore();
  window.__okapiSession = memStore();

  var PROJECT_ID = ${JSON.stringify(projectId)};
  var PARENT_ORIGIN = ${JSON.stringify(parentOrigin)};
  var pending = {};
  var mem = {};

  function flatRow(rec) {
    if (!rec || typeof rec !== "object") return rec;
    if (rec.data && typeof rec.data === "object" && !Array.isArray(rec.data)) {
      var out = {};
      for (var k in rec.data) {
        if (Object.prototype.hasOwnProperty.call(rec.data, k)) out[k] = rec.data[k];
      }
      out.id = rec.id;
      if (rec.created_at) out.created_at = rec.created_at;
      if (rec.updated_at) out.updated_at = rec.updated_at;
      return out;
    }
    return rec;
  }

  function memList(collection) {
    return (mem[collection] || []).slice();
  }

  function memCreate(collection, row) {
    if (!mem[collection]) mem[collection] = [];
    var id = "local_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    var item = Object.assign({}, row || {}, { id: id });
    mem[collection].unshift(item);
    return item;
  }

  function memUpdate(recordId, row) {
    for (var col in mem) {
      var arr = mem[col] || [];
      for (var i = 0; i < arr.length; i++) {
        if (arr[i].id === recordId) {
          arr[i] = Object.assign({}, arr[i], row || {}, { id: recordId });
          return arr[i];
        }
      }
    }
    throw new Error("Okapi: enregistrement introuvable.");
  }

  function memRemove(recordId) {
    for (var col in mem) {
      mem[col] = (mem[col] || []).filter(function(r){ return r.id !== recordId; });
    }
  }

  function callParent(op, payload) {
    return new Promise(function(resolve, reject) {
      if (!PROJECT_ID) {
        reject(new Error("Okapi: connecte-toi et sauvegarde le projet pour les données réelles."));
        return;
      }
      if (!window.parent || window.parent === window) {
        reject(new Error("Okapi: Preview hors hôte sécurisé."));
        return;
      }
      var id = "okapi_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
      pending[id] = { resolve: resolve, reject: reject };
      var msg = {
        source: ${JSON.stringify(OKAPI_MSG_SOURCE_PREVIEW)},
        type: "okapi:api",
        id: id,
        op: op,
        collection: payload && payload.collection,
        recordId: payload && payload.recordId,
        data: payload && payload.data
      };
      try {
        window.parent.postMessage(msg, PARENT_ORIGIN || "*");
      } catch (e) {
        delete pending[id];
        reject(e);
      }
      setTimeout(function(){
        if (pending[id]) {
          pending[id].reject(new Error("Okapi: délai dépassé."));
          delete pending[id];
        }
      }, 30000);
    });
  }

  window.addEventListener("message", function(ev) {
    var data = ev.data;
    if (!data) return;
    if (data.source === ${JSON.stringify(OKAPI_MSG_SOURCE_HOST)} && data.type === "okapi:mem:export") {
      if (PARENT_ORIGIN && ev.origin !== PARENT_ORIGIN && ev.origin !== "null") return;
      try {
        window.parent.postMessage({
          source: ${JSON.stringify(OKAPI_MSG_SOURCE_PREVIEW)},
          type: "okapi:mem:dump",
          id: data.id,
          mem: mem
        }, PARENT_ORIGIN || "*");
      } catch (e) {}
      return;
    }
    if (data.source !== ${JSON.stringify(OKAPI_MSG_SOURCE_HOST)} || data.type !== "okapi:api:result") return;
    if (PARENT_ORIGIN && ev.origin !== PARENT_ORIGIN && ev.origin !== "null") return;
    var slot = pending[data.id];
    if (!slot) return;
    delete pending[data.id];
    if (data.ok) slot.resolve(data.result);
    else slot.reject(new Error(data.error || "Erreur Okapi"));
  });

  window.Okapi = {
    projectId: PROJECT_ID,
    ready: true,
    cloud: Boolean(PROJECT_ID),
    secureBridge: true,
    async list(collection) {
      var key = String(collection || "items");
      if (!PROJECT_ID) return memList(key);
      var records = await callParent("list", { collection: key });
      return (records || []).map(flatRow);
    },
    async create(collection, row) {
      var key = String(collection || "items");
      if (!PROJECT_ID) return memCreate(key, row || {});
      var rec = await callParent("create", { collection: key, data: row || {} });
      return flatRow(rec);
    },
    async update(recordId, row) {
      if (!PROJECT_ID) return memUpdate(recordId, row || {});
      var rec = await callParent("update", { recordId: recordId, data: row || {} });
      return flatRow(rec);
    },
    async remove(recordId) {
      if (!PROJECT_ID) {
        memRemove(recordId);
        return true;
      }
      await callParent("remove", { recordId: recordId });
      return true;
    }
  };
  try {
    window.dispatchEvent(new CustomEvent("okapi:ready", {
      detail: { ready: true, cloud: Boolean(PROJECT_ID), secureBridge: true }
    }));
  } catch (e) {}
})();
</script>`;
}

function escapePreviewText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Page lisible quand app.html contient un faux appel d’outil. */
function recoverLeakedPreview(html: string) {
  const clean = html.match(/<!DOCTYPE html[\s\S]*?<\/html>/i);
  if (clean && !htmlHasToolLeak(clean[0])) return clean[0];
  const lines = readableLeakText(html).split("\n").filter(Boolean);
  if (lines.length < 2) return html;
  const [title, ...rest] = lines;
  const blocks = rest
    .map(
      (line) =>
        `<p class="text-base leading-relaxed text-zinc-700">${escapePreviewText(line)}</p>`,
    )
    .join("\n");
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Georgia,serif}</style>
</head>
<body class="min-h-dvh bg-stone-50 text-zinc-900">
<main class="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-4 py-16 sm:px-8">
<h1 class="text-3xl font-bold sm:text-5xl">${escapePreviewText(title)}</h1>
<div class="mt-6 grid gap-3">${blocks}</div>
</main>
</body>
</html>`;
}

/** Rend le HTML généré affichable dans l’iframe Preview (CSP + sandbox). */
export function preparePreviewHtml(html: string): string {
  let out = html.trim();
  if (!out) return out;
  if (htmlHasToolLeak(out)) out = recoverLeakedPreview(out);
  out = out.replace(/^```(?:html)?\s*/i, "").replace(/```\s*$/i, "").trim();
  if (!/<html[\s>]/i.test(out) && /&lt;html[\s>]/i.test(out)) {
    out = out
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }
  out = out.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (full, attrs: string, body: string) => {
      if (/\bsrc\s*=/i.test(attrs)) return full;
      const next = body
        .replace(/\blocalStorage\b/g, "window.__okapiLocal")
        .replace(/\bsessionStorage\b/g, "window.__okapiSession");
      return `<script${attrs}>${next}</script>`;
    },
  );
  const usesTailwind =
    /\bclass\s*=\s*["'][^"']*\b(?:flex|grid|hidden|block|bg-|text-|p-|px-|py-|m-|mx-|my-|rounded|min-h-|max-w-|gap-|items-|justify-|border|shadow|font-|w-|h-)/i.test(
      out,
    );
  if (usesTailwind && !/cdn\.tailwindcss\.com/i.test(out)) {
    const tag = `<script src="https://cdn.tailwindcss.com"></script>`;
    if (/<head[^>]*>/i.test(out)) {
      out = out.replace(/<head([^>]*)>/i, `<head$1>\n${tag}`);
    } else {
      out = `${tag}\n${out}`;
    }
  }
  return out;
}

export function injectOkapiRuntime(
  html: string,
  opts: {
    projectId: string | null;
    parentOrigin?: string;
    /** @deprecated ignored — never inject tokens */
    accessToken?: string | null;
    origin?: string;
  },
): string {
  if (!html?.trim()) return html;
  const cleaned = preparePreviewHtml(stripOkapiRuntime(html));
  const parentOrigin = opts.parentOrigin || opts.origin || "";
  const script = buildOkapiRuntimeScript({
    projectId: opts.projectId,
    parentOrigin,
  });
  const fill = `<style ${OKAPI_RUNTIME_MARKER}="1">html,body{min-height:100%;min-height:100dvh;margin:0;}</style>`;
  // En tête de <head> : le pont Okapi et la mémoire existent avant les scripts générés.
  if (/<head[^>]*>/i.test(cleaned)) {
    return cleaned.replace(/<head([^>]*)>/i, `<head$1>\n${fill}\n${script}`);
  }
  if (/<body[^>]*>/i.test(cleaned)) {
    return cleaned.replace(/<body([^>]*)>/i, `<body$1>\n${fill}\n${script}`);
  }
  return `${fill}\n${script}\n${cleaned}`;
}

export function isOkapiPreviewApiRequest(
  data: unknown,
): data is OkapiPreviewApiRequest {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    d.source === OKAPI_MSG_SOURCE_PREVIEW &&
    d.type === "okapi:api" &&
    typeof d.id === "string" &&
    (d.op === "list" ||
      d.op === "create" ||
      d.op === "update" ||
      d.op === "remove")
  );
}

export function isOkapiMemDump(
  data: unknown,
): data is OkapiMemDumpResponse {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    d.source === OKAPI_MSG_SOURCE_PREVIEW &&
    d.type === "okapi:mem:dump" &&
    typeof d.id === "string" &&
    Boolean(d.mem) &&
    typeof d.mem === "object"
  );
}

/** Demande à l’iframe Preview d’exporter sa mémoire locale (avant passage cloud). */
export function requestPreviewMemExport(
  iframe: HTMLIFrameElement | null,
  timeoutMs = 2500,
): Promise<Record<string, Record<string, unknown>[]>> {
  return new Promise((resolve) => {
    if (!iframe?.contentWindow) {
      resolve({});
      return;
    }
    const id = `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    let done = false;
    const finish = (mem: Record<string, Record<string, unknown>[]>) => {
      if (done) return;
      done = true;
      window.removeEventListener("message", onMsg);
      resolve(mem);
    };
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== iframe.contentWindow) return;
      if (!isOkapiMemDump(ev.data) || ev.data.id !== id) return;
      finish(ev.data.mem || {});
    };
    window.addEventListener("message", onMsg);
    const msg: OkapiMemExportRequest = {
      source: OKAPI_MSG_SOURCE_HOST,
      type: "okapi:mem:export",
      id,
    };
    try {
      iframe.contentWindow.postMessage(msg, "*");
    } catch {
      finish({});
      return;
    }
    window.setTimeout(() => finish({}), timeoutMs);
  });
}

/** Indicateur chrome Studio : window.Okapi live ou pas. */
export type OkapiCloudStatus = {
  ready: boolean;
  label: string;
  hint: string;
  tone: "ok" | "warn" | "off";
};

export function resolveOkapiCloudStatus(opts: {
  projectId?: string | null;
  accessToken?: string | null;
}): OkapiCloudStatus {
  if (!opts.accessToken) {
    return {
      ready: true,
      label: "Mémoire locale",
      hint: "Preview OK sans compte. Connecte-toi + Sauver pour persister dans le cloud.",
      tone: "warn",
    };
  }
  if (!opts.projectId) {
    return {
      ready: true,
      label: "À sauver",
      hint: "Tableaux Preview actifs en local. Ctrl+S pour brancher le cloud.",
      tone: "warn",
    };
  }
  return {
    ready: true,
    label: "Cloud prêt",
    hint: "Preview branchée sur la base Okapi (app_records).",
    tone: "ok",
  };
}

/** Honnêteté stacks : Preview = HTML ; autres = export ZIP. */
export function studioStackHints(snap: {
  nextjs?: string | null;
  packageJson?: string | null;
  flutter?: string | null;
  pubspec?: string | null;
  python?: string | null;
  requirements?: string | null;
}): string[] {
  const out = ["Preview · HTML"];
  if (snap.nextjs?.trim() || snap.packageJson?.trim()) {
    out.push("Next → ZIP");
  }
  if (snap.flutter?.trim() || snap.pubspec?.trim()) {
    out.push("Flutter → ZIP");
  }
  if (snap.python?.trim() || snap.requirements?.trim()) {
    out.push("Python → ZIP");
  }
  return out;
}
