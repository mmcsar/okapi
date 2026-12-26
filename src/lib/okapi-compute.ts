/** Calcul déterministe — le modèle ne doit pas réinventer un résultat déjà vérifié. */

export type ComputeHit = {
  kind: "arith" | "percent" | "equation" | "ohm" | "margin";
  expression: string;
  result: string;
  steps: string[];
};

export type LinearSolution = {
  equation: string;
  x: number;
  steps: string[];
};

function roundNice(value: number) {
  if (!Number.isFinite(value)) return value;
  const rounded = Math.round(value * 1e10) / 1e10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatFrNumber(value: number) {
  const n = roundNice(value);
  if (!Number.isFinite(n)) return String(value);
  if (Number.isInteger(n)) return String(n);
  return String(n).replace(".", ",");
}

export function parseFrNumber(raw: string): number | null {
  const text = raw.replace(/\s/g, "").replace(/−/g, "-").trim();
  if (!text) return null;
  let normalized = text;
  if (normalized.includes(",") && normalized.includes(".")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function normalizeOps(text: string) {
  return text
    .replace(/[×xX]/g, "*")
    .replace(/[÷:]/g, "/")
    .replace(/−/g, "-")
    .replace(/,/g, ".");
}

type Tok = { t: "num"; v: number } | { t: "op"; v: string };

function tokenizeExpr(source: string): Tok[] | null {
  const text = normalizeOps(source).replace(/\s+/g, "");
  if (!text || /[^0-9+\-*/().]/.test(text)) return null;
  const tokens: Tok[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if ("+-*/()".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i + 1;
      while (j < text.length && /[0-9.]/.test(text[j])) j += 1;
      const value = Number(text.slice(i, j));
      if (!Number.isFinite(value)) return null;
      tokens.push({ t: "num", v: value });
      i = j;
      continue;
    }
    return null;
  }
  return tokens;
}

function evalTokens(tokens: Tok[]): number | null {
  let i = 0;
  const peek = () => tokens[i];
  const eat = () => tokens[i++];

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (peek()?.t === "op" && (peek() as { v: string }).v && "+-".includes((peek() as { v: string }).v)) {
      const op = (eat() as { v: string }).v;
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (peek()?.t === "op" && "*/".includes((peek() as { v: string }).v)) {
      const op = (eat() as { v: string }).v;
      const right = parseFactor();
      if (right === null) return null;
      if (op === "/" && right === 0) return null;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number | null {
    const tok = peek();
    if (!tok) return null;
    if (tok.t === "op" && tok.v === "-") {
      eat();
      const inner = parseFactor();
      return inner === null ? null : -inner;
    }
    if (tok.t === "op" && tok.v === "+") {
      eat();
      return parseFactor();
    }
    if (tok.t === "op" && tok.v === "(") {
      eat();
      const inner = parseExpr();
      const close = eat();
      if (inner === null || !close || close.t !== "op" || close.v !== ")") return null;
      return inner;
    }
    if (tok.t === "num") {
      eat();
      return tok.v;
    }
    return null;
  }

  const value = parseExpr();
  if (value === null || i !== tokens.length) return null;
  return roundNice(value);
}

export function evalArithmetic(expression: string): number | null {
  const tokens = tokenizeExpr(expression);
  if (!tokens || tokens.length < 3) return null;
  return evalTokens(tokens);
}

function hasCalcCue(message: string) {
  const n = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return /\b(calcule|calcul|combien|total|somme|produit|difference|reste|fois|divise|pourcent|marge|benefice|prix)\b/.test(
    n,
  );
}

function extractExpressions(message: string) {
  const found: string[] = [];
  const re =
    /(?:\(|-)?\d[\d\s.,]*\s*[+\-*/×xX÷]\s*(?:\(|-)?\d[\d\s.,)]*(?:\s*[+\-*/×xX÷]\s*(?:\(|-)?\d[\d\s.,)]*)*/g;
  for (const match of message.matchAll(re)) {
    const expr = match[0].replace(/\s+/g, " ").trim();
    if (expr.length >= 3) found.push(expr);
  }
  return [...new Set(found)].slice(0, 4);
}

type Side = { x: number; c: number };

function parseLinearSide(raw: string): Side | null {
  const text = raw
    .toLowerCase()
    .replace(/−/g, "-")
    .replace(/\s+/g, "")
    .replace(/,/g, ".");
  if (!text || /[^0-9x+\-.]/.test(text)) return null;
  const tokens = text.match(/[+-]|[0-9]+(?:\.[0-9]+)?|x/g);
  if (!tokens) return null;
  let x = 0;
  let c = 0;
  let sign = 1;
  let pending: number | null = null;
  let sawValue = false;

  const flushConst = () => {
    if (pending !== null) {
      c += sign * pending;
      pending = null;
      sawValue = true;
    }
  };

  for (const tok of tokens) {
    if (tok === "+" || tok === "-") {
      flushConst();
      sign = tok === "-" ? -1 : 1;
      continue;
    }
    if (tok === "x") {
      const coef = pending === null ? 1 : pending;
      x += sign * coef;
      pending = null;
      sawValue = true;
      sign = 1;
      continue;
    }
    if (pending !== null) return null;
    pending = Number(tok);
    if (!Number.isFinite(pending)) return null;
  }
  flushConst();
  return sawValue ? { x, c } : null;
}

function mathSegments(raw: string) {
  return raw
    .replace(/[A-Za-zÀ-ÿ]{2,}/g, "|")
    .replace(/[^0-9xX+\-.,\s]/g, "|")
    .split("|")
    .map((part) => part.trim().replace(/[.,\s]+$/, ""))
    .filter((part) => /[0-9x]/i.test(part));
}

function extractEquationPair(message: string): [string, string] | null {
  const cleaned = message.replace(/−/g, "-");
  const idx = cleaned.search(/=/);
  if (idx < 0) return null;
  const left = mathSegments(cleaned.slice(Math.max(0, idx - 48), idx)).at(-1) ?? "";
  const right = mathSegments(cleaned.slice(idx + 1, idx + 49))[0] ?? "";
  if (!left || !right || !/x/i.test(`${left}${right}`)) return null;
  return [left, right];
}

export function solveLinearEquation(message: string): LinearSolution | null {
  const pair = extractEquationPair(message);
  if (!pair) return null;
  const left = parseLinearSide(pair[0]);
  const right = parseLinearSide(pair[1]);
  if (!left || !right) return null;
  const a = left.x - right.x;
  const b = right.c - left.c;
  if (Math.abs(a) < 1e-12) return null;
  const x = roundNice(b / a);
  const equation = `${pair[0].replace(/\s+/g, " ").trim()} = ${pair[1].replace(/\s+/g, " ").trim()}`;
  const isolated = `${formatFrNumber(a)}x = ${formatFrNumber(b)}`;
  return {
    equation,
    x,
    steps: [
      `Écrire ${equation}.`,
      `Regrouper les termes en x d'un côté et les nombres de l'autre : ${isolated}.`,
      `Diviser par ${formatFrNumber(a)} : x = ${formatFrNumber(x)}.`,
      `Vérifier en remplaçant x par ${formatFrNumber(x)} dans l'équation de départ.`,
    ],
  };
}

function labeledNumber(text: string, labels: RegExp) {
  const match = text.match(labels);
  if (!match?.[1]) return null;
  return parseFrNumber(match[1]);
}

export function solveOhm(message: string): ComputeHit | null {
  const text = message.replace(/−/g, "-");
  const u =
    labeledNumber(text, /\b(?:u|tension)\s*[=:]\s*(-?\d+(?:[.,]\d+)?)/i) ??
    labeledNumber(text, /(-?\d+(?:[.,]\d+)?)\s*(?:v|volts?)\b/i);
  const r =
    labeledNumber(text, /\b(?:r|r[ée]sistance)\s*[=:]\s*(-?\d+(?:[.,]\d+)?)/i) ??
    labeledNumber(text, /(-?\d+(?:[.,]\d+)?)\s*(?:ω|ohms?)\b/i);
  const i =
    labeledNumber(text, /\b(?:i|intensit[ée])\s*[=:]\s*(-?\d+(?:[.,]\d+)?)/i) ??
    labeledNumber(text, /(-?\d+(?:[.,]\d+)?)\s*(?:a|amp[eè]res?)\b/i);

  const known = [u, r, i].filter((value) => value !== null).length;
  if (known < 2) return null;

  if (u === null && r !== null && i !== null) {
    const value = roundNice(r * i);
    return {
      kind: "ohm",
      expression: `U = R × I avec R = ${formatFrNumber(r)} Ω et I = ${formatFrNumber(i)} A`,
      result: `U = ${formatFrNumber(value)} V`,
      steps: [
        "Formule : U = R × I.",
        `Substitution : U = ${formatFrNumber(r)} × ${formatFrNumber(i)}.`,
        `Résultat : U = ${formatFrNumber(value)} V.`,
      ],
    };
  }
  if (i === null && u !== null && r !== null && r !== 0) {
    const value = roundNice(u / r);
    return {
      kind: "ohm",
      expression: `I = U / R avec U = ${formatFrNumber(u)} V et R = ${formatFrNumber(r)} Ω`,
      result: `I = ${formatFrNumber(value)} A`,
      steps: [
        "Formule : I = U / R.",
        `Substitution : I = ${formatFrNumber(u)} / ${formatFrNumber(r)}.`,
        `Résultat : I = ${formatFrNumber(value)} A.`,
      ],
    };
  }
  if (r === null && u !== null && i !== null && i !== 0) {
    const value = roundNice(u / i);
    return {
      kind: "ohm",
      expression: `R = U / I avec U = ${formatFrNumber(u)} V et I = ${formatFrNumber(i)} A`,
      result: `R = ${formatFrNumber(value)} Ω`,
      steps: [
        "Formule : R = U / I.",
        `Substitution : R = ${formatFrNumber(u)} / ${formatFrNumber(i)}.`,
        `Résultat : R = ${formatFrNumber(value)} Ω.`,
      ],
    };
  }
  return null;
}

function solvePercent(message: string): ComputeHit[] {
  const hits: ComputeHit[] = [];
  const ofMatch = message.match(
    /(\d+(?:[.,]\d+)?)\s*%\s*(?:de|du|des|sur)?\s*(\d[\d\s.,]*)/i,
  );
  if (ofMatch) {
    const pct = parseFrNumber(ofMatch[1]);
    const base = parseFrNumber(ofMatch[2]);
    if (pct !== null && base !== null) {
      const value = roundNice((pct / 100) * base);
      hits.push({
        kind: "percent",
        expression: `${formatFrNumber(pct)} % de ${formatFrNumber(base)}`,
        result: formatFrNumber(value),
        steps: [
          `${formatFrNumber(pct)} % = ${formatFrNumber(pct)} / 100 = ${formatFrNumber(pct / 100)}.`,
          `${formatFrNumber(pct / 100)} × ${formatFrNumber(base)} = ${formatFrNumber(value)}.`,
        ],
      });
    }
  }

  const discount = message.match(
    /(?:remise|r[ée]duction)\s+(?:de\s+)?(\d+(?:[.,]\d+)?)\s*%\s*(?:sur|de)?\s*(\d[\d\s.,]*)/i,
  );
  if (discount) {
    const pct = parseFrNumber(discount[1]);
    const base = parseFrNumber(discount[2]);
    if (pct !== null && base !== null) {
      const cut = roundNice((pct / 100) * base);
      const pay = roundNice(base - cut);
      hits.push({
        kind: "percent",
        expression: `remise de ${formatFrNumber(pct)} % sur ${formatFrNumber(base)}`,
        result: `à payer ${formatFrNumber(pay)} (remise ${formatFrNumber(cut)})`,
        steps: [
          `Remise = ${formatFrNumber(pct)} % × ${formatFrNumber(base)} = ${formatFrNumber(cut)}.`,
          `Prix après remise = ${formatFrNumber(base)} − ${formatFrNumber(cut)} = ${formatFrNumber(pay)}.`,
        ],
      });
    }
  }
  return hits;
}

function solveMargin(message: string): ComputeHit | null {
  const buy = labeledNumber(
    message,
    /(?:achat|achet[ée]|co[uû]t|prix d['’]achat)\s*(?:de\s+|à\s+|a\s+)?(-?\d[\d\s.,]*)/i,
  );
  const sell = labeledNumber(
    message,
    /(?:vente|vendu|prix de vente)\s*(?:de\s+|à\s+|a\s+)?(-?\d[\d\s.,]*)/i,
  );
  if (buy === null || sell === null) return null;
  const margin = roundNice(sell - buy);
  const rate = buy !== 0 ? roundNice((margin / buy) * 100) : null;
  return {
    kind: "margin",
    expression: `vente ${formatFrNumber(sell)} − achat ${formatFrNumber(buy)}`,
    result:
      rate === null
        ? `marge ${formatFrNumber(margin)}`
        : `marge ${formatFrNumber(margin)} (${formatFrNumber(rate)} % du prix d'achat)`,
    steps: [
      `Marge = prix de vente − prix d'achat = ${formatFrNumber(sell)} − ${formatFrNumber(buy)} = ${formatFrNumber(margin)}.`,
      rate === null
        ? "Le taux de marge demande un prix d'achat différent de zéro."
        : `Taux = ${formatFrNumber(margin)} / ${formatFrNumber(buy)} × 100 = ${formatFrNumber(rate)} %.`,
    ],
  };
}

export function computeFromMessage(message: string): ComputeHit[] {
  const hits: ComputeHit[] = [];
  const equation = solveLinearEquation(message);
  if (equation) {
    hits.push({
      kind: "equation",
      expression: equation.equation,
      result: `x = ${formatFrNumber(equation.x)}`,
      steps: equation.steps,
    });
  }
  const ohm = solveOhm(message);
  if (ohm) hits.push(ohm);
  hits.push(...solvePercent(message));
  const margin = solveMargin(message);
  if (margin) hits.push(margin);

  const calcCue = hasCalcCue(message);
  for (const expression of extractExpressions(message)) {
    if (!calcCue && !/[*/×xX÷()]/.test(expression)) continue;
    if (/%/.test(message) && hits.some((hit) => hit.kind === "percent")) continue;
    const value = evalArithmetic(expression);
    if (value === null) continue;
    hits.push({
      kind: "arith",
      expression,
      result: formatFrNumber(value),
      steps: [`${expression} = ${formatFrNumber(value)}.`],
    });
  }

  const unique: ComputeHit[] = [];
  for (const hit of hits) {
    if (unique.some((item) => item.kind === hit.kind && item.result === hit.result)) continue;
    unique.push(hit);
  }
  return unique.slice(0, 6);
}

export function computeSystemBlock(hits: ComputeHit[]) {
  if (!hits.length) return "";
  const lines = hits.map((hit, index) => {
    const steps = hit.steps.map((step) => `    ${step}`).join("\n");
    return `${index + 1}. [${hit.kind}] ${hit.expression}\n    RÉSULTAT VÉRIFIÉ : ${hit.result}\n${steps}`;
  });
  return `\n\nCALCULS VÉRIFIÉS PAR LE MOTEUR OKAPI (ne pas recalculer autrement, ne pas contredire) :
${lines.join("\n")}
Utilise ces résultats tels quels. Montre la même démarche. Si l'utilisateur a donné un autre chiffre, corrige-le avec ce résultat.`;
}

function normalizeAsk(message: string) {
  return message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function shouldServeComputedAnswer(message: string) {
  const hits = computeFromMessage(message);
  if (!hits.length) return false;
  const n = normalizeAsk(message);
  if (n.length > 240) return false;
  if (/\b(conseil|strategie|business|que faire|pourquoi ouvrir)\b/.test(n) && !/\b(calcule|calcul|resous|combien)\b/.test(n)) {
    return false;
  }
  return (
    /\b(calcule|calcul|combien|resous|resoudre|equation|pourcent|remise|marge|benefice|ohm|tension|resistance)\b/.test(n) ||
    /%/.test(message) ||
    hits.some((hit) => hit.kind === "equation" || hit.kind === "ohm")
  );
}

export function formatComputedAnswer(message: string) {
  const hits = computeFromMessage(message);
  if (!hits.length) return null;
  const unit = /\bcdf\b/i.test(message) ? " CDF" : /\busd\b/i.test(message) ? " USD" : "";
  const blocks = hits.map((hit) => {
    const result = /[A-Za-zÀ-ÿ]/.test(hit.result) ? hit.result : `${hit.result}${unit}`;
    const steps = hit.steps.map((step) => `- ${step}`).join("\n");
    return `${result}\n${hit.expression} → ${hit.result}.\n${steps}`;
  });
  return blocks.join("\n\n");
}

export function missingCalcData(message: string): string | null {
  const n = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (/\bmarge|benefice\b/.test(n) && !solveMargin(message) && !/\d/.test(message)) {
    return "Pour calculer une marge, il faut le prix d'achat et le prix de vente.";
  }
  if (/\bloi d ohm|ohm\b/.test(n) && !solveOhm(message) && (n.match(/\d/g) || []).length < 2) {
    return "Pour la loi d'Ohm, il faut deux grandeurs parmi U, R et I, avec leurs unités.";
  }
  return null;
}
