/** Calcul déterministe — le modèle ne doit pas réinventer un résultat déjà vérifié. */

export type ComputeHit = {
  kind:
    | "arith"
    | "percent"
    | "equation"
    | "quadratic"
    | "system"
    | "ohm"
    | "margin"
    | "average"
    | "vat"
    | "geometry"
    | "speed"
    | "convert";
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

function formatPoly(a: number, b: number, c: number) {
  const parts: string[] = [];
  const push = (coef: number, symbol: string) => {
    if (Math.abs(coef) < 1e-12) return;
    const abs = formatFrNumber(Math.abs(coef));
    const body = symbol ? (Math.abs(coef) === 1 ? symbol : `${abs}${symbol}`) : abs;
    if (!parts.length) {
      parts.push(coef < 0 ? `−${body}` : body);
      return;
    }
    parts.push(coef < 0 ? `− ${body}` : `+ ${body}`);
  };
  push(a, "x^2");
  push(b, "x");
  push(c, "");
  return `${parts.join(" ") || "0"} = 0`;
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
  if (!text || /[^0-9+\-*/().^]/.test(text)) return null;
  const tokens: Tok[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if ("+-*/()^".includes(ch)) {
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
    let left = parsePower();
    if (left === null) return null;
    while (peek()?.t === "op" && "*/".includes((peek() as { v: string }).v)) {
      const op = (eat() as { v: string }).v;
      const right = parsePower();
      if (right === null) return null;
      if (op === "/" && right === 0) return null;
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parsePower(): number | null {
    const left = parseFactor();
    if (left === null) return null;
    if (peek()?.t === "op" && (peek() as { v: string }).v === "^") {
      eat();
      const right = parsePower();
      if (right === null) return null;
      const value = left ** right;
      return Number.isFinite(value) ? value : null;
    }
    return left;
  }

  function parseFactor(): number | null {
    const tok = peek();
    if (!tok) return null;
    if (tok.t === "op" && tok.v === "-") {
      eat();
      const inner = parsePower();
      return inner === null ? null : -inner;
    }
    if (tok.t === "op" && tok.v === "+") {
      eat();
      return parsePower();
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
  return /\b(calcule|calcul|combien|total|somme|produit|difference|reste|fois|divise|pourcent|marge|benefice|prix|moyenne|tva|aire|perimetre|vitesse|convertis|puissance)\b/.test(
    n,
  );
}

function extractExpressions(message: string) {
  const found: string[] = [];
  const re =
    /(?:\(|-)?\d[\d\s.,]*\s*[+\-*/×xX÷^]\s*(?:\(|-)?\d[\d\s.,)]*(?:\s*[+\-*/×xX÷^]\s*(?:\(|-)?\d[\d\s.,)]*)*/g;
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

function equationSides(message: string): [string, string] | null {
  const cleaned = message.replace(/−/g, "-").replace(/²/g, "^2");
  const idx = cleaned.search(/=/);
  if (idx < 0) return null;
  const left = cleaned
    .slice(Math.max(0, idx - 72), idx)
    .replace(/[A-Za-wyzA-WYZÀ-ÿ]/g, " ")
    .trim();
  const right = cleaned
    .slice(idx + 1, idx + 73)
    .replace(/[A-Za-wyzA-WYZÀ-ÿ]/g, " ")
    .trim();
  const leftChunk = left.match(/[0-9xX^+\-.,\s]+$/)?.[0]?.trim() ?? "";
  const rightChunk = right.match(/^[0-9xX^+\-.,\s]+/)?.[0]?.trim() ?? "";
  if (!leftChunk || !rightChunk) return null;
  return [leftChunk, rightChunk];
}

function parseQuadraticSide(raw: string): { a: number; b: number; c: number } | null {
  const text = raw
    .toLowerCase()
    .replace(/−/g, "-")
    .replace(/²/g, "^2")
    .replace(/\s+/g, "")
    .replace(/,/g, ".");
  if (!text.includes("x")) return null;
  const terms = text.replace(/-/g, "+-").split("+").filter(Boolean);
  let a = 0;
  let b = 0;
  let c = 0;
  let saw = false;
  for (const term of terms) {
    if (term.includes("x^2")) {
      const coefRaw = term.replace("x^2", "");
      const coef =
        coefRaw === "" || coefRaw === "+"
          ? 1
          : coefRaw === "-"
            ? -1
            : Number(coefRaw);
      if (!Number.isFinite(coef)) return null;
      a += coef;
      saw = true;
      continue;
    }
    if (term.includes("x")) {
      if (term.includes("^")) return null;
      const coefRaw = term.replace("x", "");
      const coef =
        coefRaw === "" || coefRaw === "+"
          ? 1
          : coefRaw === "-"
            ? -1
            : Number(coefRaw);
      if (!Number.isFinite(coef)) return null;
      b += coef;
      saw = true;
      continue;
    }
    const value = Number(term);
    if (!Number.isFinite(value)) return null;
    c += value;
    saw = true;
  }
  return saw ? { a, b, c } : null;
}

export function solveQuadratic(message: string): ComputeHit | null {
  const cleaned = message.replace(/−/g, "-").replace(/²/g, "^2");
  if (!/x\s*\^\s*2/i.test(cleaned)) return null;
  const sides = equationSides(cleaned);
  if (!sides) return null;
  const left = parseQuadraticSide(sides[0]);
  const right = parseQuadraticSide(sides[1]) ?? parseQuadraticSide(`${sides[1]}+0x`);
  if (!left) return null;
  const rightPoly = right ?? { a: 0, b: 0, c: parseFrNumber(sides[1]) ?? NaN };
  if (!Number.isFinite(rightPoly.c) && !right) return null;
  const a = roundNice(left.a - (right?.a ?? 0));
  const b = roundNice(left.b - (right?.b ?? 0));
  const c = roundNice(left.c - (right ? right.c : (parseFrNumber(sides[1]) ?? 0)));
  if (Math.abs(a) < 1e-12) return null;
  const disc = roundNice(b * b - 4 * a * c);
  const equation = `${sides[0].replace(/\s+/g, " ").trim()} = ${sides[1].replace(/\s+/g, " ").trim()}`;
  if (disc < 0) {
    return {
      kind: "quadratic",
      expression: equation,
      result: "aucune solution réelle",
      steps: [
        `Mettre sous la forme ${formatPoly(a, b, c)}.`,
        `Discriminant Δ = b^2 − 4ac = ${formatFrNumber(disc)}.`,
        "Δ < 0 : pas de solution réelle.",
      ],
    };
  }
  if (Math.abs(disc) < 1e-12) {
    const x = roundNice(-b / (2 * a));
    return {
      kind: "quadratic",
      expression: equation,
      result: `x = ${formatFrNumber(x)}`,
      steps: [
        `Forme réduite : ${formatPoly(a, b, c)}.`,
        `Δ = ${formatFrNumber(disc)} : une solution double.`,
        `x = −b / 2a = ${formatFrNumber(x)}.`,
      ],
    };
  }
  const root = Math.sqrt(disc);
  const x1 = roundNice((-b - root) / (2 * a));
  const x2 = roundNice((-b + root) / (2 * a));
  return {
    kind: "quadratic",
    expression: equation,
    result: `x1 = ${formatFrNumber(x1)} ; x2 = ${formatFrNumber(x2)}`,
    steps: [
      `Forme réduite : ${formatPoly(a, b, c)}.`,
      `Δ = b^2 − 4ac = ${formatFrNumber(disc)}.`,
      `x1 = (−b − √Δ) / 2a = ${formatFrNumber(x1)}.`,
      `x2 = (−b + √Δ) / 2a = ${formatFrNumber(x2)}.`,
      "Vérifier en remplaçant chaque racine dans l'équation de départ.",
    ],
  };
}

function parseXYSide(raw: string): { x: number; y: number; c: number } | null {
  const text = raw
    .toLowerCase()
    .replace(/−/g, "-")
    .replace(/\s+/g, "")
    .replace(/,/g, ".");
  if (!/[xy]/.test(text) || /[^0-9xy+\-.]/.test(text)) return null;
  const terms = text.replace(/-/g, "+-").split("+").filter(Boolean);
  let x = 0;
  let y = 0;
  let c = 0;
  let saw = false;
  for (const term of terms) {
    if (term.includes("x") && term.includes("y")) return null;
    if (term.includes("x")) {
      const coefRaw = term.replace("x", "");
      const coef =
        coefRaw === "" || coefRaw === "+"
          ? 1
          : coefRaw === "-"
            ? -1
            : Number(coefRaw);
      if (!Number.isFinite(coef)) return null;
      x += coef;
      saw = true;
      continue;
    }
    if (term.includes("y")) {
      const coefRaw = term.replace("y", "");
      const coef =
        coefRaw === "" || coefRaw === "+"
          ? 1
          : coefRaw === "-"
            ? -1
            : Number(coefRaw);
      if (!Number.isFinite(coef)) return null;
      y += coef;
      saw = true;
      continue;
    }
    const value = Number(term);
    if (!Number.isFinite(value)) return null;
    c += value;
    saw = true;
  }
  return saw ? { x, y, c } : null;
}

export function solveLinearSystem(message: string): ComputeHit | null {
  const cleaned = message.replace(/−/g, "-");
  const matches = [...cleaned.matchAll(/([0-9xyXY+\-.,\s]{3,40})=([0-9xyXY+\-.,\s]{1,40})/g)];
  if (matches.length < 2) return null;
  const eqs = matches.slice(0, 2).map((match) => {
    const left = parseXYSide(match[1]);
    const right = parseXYSide(match[2]) ?? {
      x: 0,
      y: 0,
      c: parseFrNumber(match[2]) ?? NaN,
    };
    if (!left || !Number.isFinite(right.c)) return null;
    return {
      x: left.x - right.x,
      y: left.y - right.y,
      c: right.c - left.c,
      label: `${match[1].replace(/\s+/g, " ").trim()} = ${match[2].replace(/\s+/g, " ").trim()}`,
    };
  });
  if (!eqs[0] || !eqs[1]) return null;
  const det = eqs[0].x * eqs[1].y - eqs[1].x * eqs[0].y;
  if (Math.abs(det) < 1e-12) return null;
  const x = roundNice((eqs[0].c * eqs[1].y - eqs[1].c * eqs[0].y) / det);
  const y = roundNice((eqs[0].x * eqs[1].c - eqs[1].x * eqs[0].c) / det);
  return {
    kind: "system",
    expression: `${eqs[0].label} ; ${eqs[1].label}`,
    result: `x = ${formatFrNumber(x)} ; y = ${formatFrNumber(y)}`,
    steps: [
      `Système : ${eqs[0].label} et ${eqs[1].label}.`,
      `Déterminant = ${formatFrNumber(det)}.`,
      `x = ${formatFrNumber(x)}.`,
      `y = ${formatFrNumber(y)}.`,
      "Vérifier les deux équations avec ces valeurs.",
    ],
  };
}

function solveAverage(message: string): ComputeHit | null {
  const n = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (!/\bmoyenne\b/.test(n)) return null;
  const nums = [...message.matchAll(/-?\d+(?:[.,]\d+)?/g)]
    .map((match) => parseFrNumber(match[0]))
    .filter((value): value is number => value !== null);
  if (nums.length < 2) return null;
  const sum = nums.reduce((acc, value) => acc + value, 0);
  const avg = roundNice(sum / nums.length);
  return {
    kind: "average",
    expression: `moyenne de ${nums.map(formatFrNumber).join(", ")}`,
    result: formatFrNumber(avg),
    steps: [
      `Somme = ${nums.map(formatFrNumber).join(" + ")} = ${formatFrNumber(sum)}.`,
      `Moyenne = ${formatFrNumber(sum)} / ${nums.length} = ${formatFrNumber(avg)}.`,
    ],
  };
}

function solveVat(message: string): ComputeHit | null {
  const n = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (!/\b(tva|ttc|hors taxe|\bht\b)\b/.test(n) && !/\btva\b/.test(n)) return null;
  const rateMatch = message.match(/(\d+(?:[.,]\d+)?)\s*%/);
  const amountMatch = message.match(
    /(\d[\d\s.,]*)\s*(?:cdf|usd|fc|francs?)?/i,
  );
  const rate = rateMatch ? parseFrNumber(rateMatch[1]) : 16;
  const amount = amountMatch ? parseFrNumber(amountMatch[1]) : null;
  if (rate === null || amount === null) return null;
  const remove = /\b(ht|hors taxe|sans tva|enlever la tva|retirer la tva)\b/.test(n);
  if (remove) {
    const ht = roundNice(amount / (1 + rate / 100));
    const tax = roundNice(amount - ht);
    return {
      kind: "vat",
      expression: `TTC ${formatFrNumber(amount)} → HT, TVA ${formatFrNumber(rate)} %`,
      result: `HT ${formatFrNumber(ht)} (TVA ${formatFrNumber(tax)})`,
      steps: [
        `HT = TTC / (1 + taux) = ${formatFrNumber(amount)} / ${formatFrNumber(1 + rate / 100)} = ${formatFrNumber(ht)}.`,
        `TVA = ${formatFrNumber(amount)} − ${formatFrNumber(ht)} = ${formatFrNumber(tax)}.`,
      ],
    };
  }
  const tax = roundNice((rate / 100) * amount);
  const ttc = roundNice(amount + tax);
  return {
    kind: "vat",
    expression: `HT ${formatFrNumber(amount)} + TVA ${formatFrNumber(rate)} %`,
    result: `TTC ${formatFrNumber(ttc)} (TVA ${formatFrNumber(tax)})`,
    steps: [
      rateMatch
        ? `Taux donné : ${formatFrNumber(rate)} %.`
        : "Taux RDC par défaut : 16 %.",
      `TVA = ${formatFrNumber(rate)} % × ${formatFrNumber(amount)} = ${formatFrNumber(tax)}.`,
      `TTC = ${formatFrNumber(amount)} + ${formatFrNumber(tax)} = ${formatFrNumber(ttc)}.`,
    ],
  };
}

function solveGeometry(message: string): ComputeHit | null {
  const n = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (!/\b(aire|perimetre|surface|rectangle|carre|cercle|rayon)\b/.test(n)) {
    return null;
  }
  const radius =
    labeledNumber(message, /(?:rayon|r)\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)/i) ??
    labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*(?:cm|m|mm)\b/i);
  if (/\b(cercle|rayon|disque)\b/.test(n) && radius !== null && radius > 0) {
    const area = roundNice(Math.PI * radius * radius);
    const peri = roundNice(2 * Math.PI * radius);
    const wantPeri = /\bperimetre|circonference\b/.test(n) && !/\baire|surface\b/.test(n);
    return {
      kind: "geometry",
      expression: `cercle de rayon ${formatFrNumber(radius)}`,
      result: wantPeri
        ? `périmètre ${formatFrNumber(peri)}`
        : `aire ${formatFrNumber(area)}`,
      steps: wantPeri
        ? [
            "Périmètre = 2 × π × r.",
            `2 × π × ${formatFrNumber(radius)} = ${formatFrNumber(peri)}.`,
          ]
        : [
            "Aire = π × r^2.",
            `π × ${formatFrNumber(radius)}^2 = ${formatFrNumber(area)}.`,
          ],
    };
  }
  const length = labeledNumber(
    message,
    /(?:longueur|l)\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)/i,
  );
  const width = labeledNumber(
    message,
    /(?:largeur|l)\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)/i,
  );
  const side = labeledNumber(
    message,
    /(?:cote|côté|cote)\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)/i,
  );
  if (/\bcarre\b/.test(n) && (side !== null || length !== null)) {
    const a = side ?? length!;
    const wantPeri = /\bperimetre\b/.test(n) && !/\baire|surface\b/.test(n);
    return {
      kind: "geometry",
      expression: `carré de côté ${formatFrNumber(a)}`,
      result: wantPeri
        ? `périmètre ${formatFrNumber(roundNice(4 * a))}`
        : `aire ${formatFrNumber(roundNice(a * a))}`,
      steps: wantPeri
        ? [`Périmètre = 4 × ${formatFrNumber(a)} = ${formatFrNumber(4 * a)}.`]
        : [`Aire = ${formatFrNumber(a)} × ${formatFrNumber(a)} = ${formatFrNumber(a * a)}.`],
    };
  }
  if (length !== null && width !== null) {
    const wantPeri = /\bperimetre\b/.test(n) && !/\baire|surface\b/.test(n);
    const area = roundNice(length * width);
    const peri = roundNice(2 * (length + width));
    return {
      kind: "geometry",
      expression: `rectangle ${formatFrNumber(length)} × ${formatFrNumber(width)}`,
      result: wantPeri ? `périmètre ${formatFrNumber(peri)}` : `aire ${formatFrNumber(area)}`,
      steps: wantPeri
        ? [
            `Périmètre = 2 × (L + l) = 2 × (${formatFrNumber(length)} + ${formatFrNumber(width)}) = ${formatFrNumber(peri)}.`,
          ]
        : [
            `Aire = L × l = ${formatFrNumber(length)} × ${formatFrNumber(width)} = ${formatFrNumber(area)}.`,
          ],
    };
  }
  return null;
}

function solveSpeed(message: string): ComputeHit | null {
  const n = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (!/\b(vitesse|distance|duree|temps|km\/h|kmh)\b/.test(n)) return null;
  const distance =
    labeledNumber(message, /(?:distance|d)\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)/i) ??
    labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*km\b/i);
  const time =
    labeledNumber(message, /(?:temps|duree|t)\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)/i) ??
    labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*(?:h|heures?)\b/i);
  const speed =
    labeledNumber(message, /(?:vitesse|v)\s*[=:]?\s*(-?\d+(?:[.,]\d+)?)/i) ??
    labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*km\s*\/\s*h/i);
  const known = [distance, time, speed].filter((value) => value !== null).length;
  if (known < 2) return null;
  if (speed === null && distance !== null && time !== null && time !== 0) {
    const value = roundNice(distance / time);
    return {
      kind: "speed",
      expression: `v = d / t avec d = ${formatFrNumber(distance)} km et t = ${formatFrNumber(time)} h`,
      result: `v = ${formatFrNumber(value)} km/h`,
      steps: [
        "Formule : v = d / t.",
        `v = ${formatFrNumber(distance)} / ${formatFrNumber(time)} = ${formatFrNumber(value)} km/h.`,
      ],
    };
  }
  if (distance === null && speed !== null && time !== null) {
    const value = roundNice(speed * time);
    return {
      kind: "speed",
      expression: `d = v × t avec v = ${formatFrNumber(speed)} km/h et t = ${formatFrNumber(time)} h`,
      result: `d = ${formatFrNumber(value)} km`,
      steps: [
        "Formule : d = v × t.",
        `d = ${formatFrNumber(speed)} × ${formatFrNumber(time)} = ${formatFrNumber(value)} km.`,
      ],
    };
  }
  if (time === null && distance !== null && speed !== null && speed !== 0) {
    const value = roundNice(distance / speed);
    return {
      kind: "speed",
      expression: `t = d / v avec d = ${formatFrNumber(distance)} km et v = ${formatFrNumber(speed)} km/h`,
      result: `t = ${formatFrNumber(value)} h`,
      steps: [
        "Formule : t = d / v.",
        `t = ${formatFrNumber(distance)} / ${formatFrNumber(speed)} = ${formatFrNumber(value)} h.`,
      ],
    };
  }
  return null;
}

function solveConvert(message: string): ComputeHit | null {
  const n = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (!/\b(convertis|conversion|en metres|en km|en kg|en g|combien de)\b/.test(n)) {
    return null;
  }
  const km = labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*km\b/i);
  const m = labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*m\b/i);
  const kg = labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*kg\b/i);
  const g = labeledNumber(message, /(-?\d+(?:[.,]\d+)?)\s*g\b/i);
  if (km !== null && /\b(en m|metres|metres)\b/.test(n)) {
    const value = roundNice(km * 1000);
    return {
      kind: "convert",
      expression: `${formatFrNumber(km)} km en m`,
      result: `${formatFrNumber(value)} m`,
      steps: [`1 km = 1000 m.`, `${formatFrNumber(km)} × 1000 = ${formatFrNumber(value)} m.`],
    };
  }
  if (m !== null && /\b(en km|kilometres)\b/.test(n)) {
    const value = roundNice(m / 1000);
    return {
      kind: "convert",
      expression: `${formatFrNumber(m)} m en km`,
      result: `${formatFrNumber(value)} km`,
      steps: [`1 km = 1000 m.`, `${formatFrNumber(m)} / 1000 = ${formatFrNumber(value)} km.`],
    };
  }
  if (kg !== null && /\b(en g|grammes)\b/.test(n)) {
    const value = roundNice(kg * 1000);
    return {
      kind: "convert",
      expression: `${formatFrNumber(kg)} kg en g`,
      result: `${formatFrNumber(value)} g`,
      steps: [`1 kg = 1000 g.`, `${formatFrNumber(kg)} × 1000 = ${formatFrNumber(value)} g.`],
    };
  }
  if (g !== null && /\b(en kg|kilogrammes)\b/.test(n)) {
    const value = roundNice(g / 1000);
    return {
      kind: "convert",
      expression: `${formatFrNumber(g)} g en kg`,
      result: `${formatFrNumber(value)} kg`,
      steps: [`1 kg = 1000 g.`, `${formatFrNumber(g)} / 1000 = ${formatFrNumber(value)} kg.`],
    };
  }
  return null;
}

export function computeFromMessage(message: string): ComputeHit[] {
  const hits: ComputeHit[] = [];
  const quadratic = solveQuadratic(message);
  if (quadratic) hits.push(quadratic);
  const system = !quadratic ? solveLinearSystem(message) : null;
  if (system) hits.push(system);
  const equation = !quadratic && !system ? solveLinearEquation(message) : null;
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
  const average = solveAverage(message);
  if (average) hits.push(average);
  const vat = solveVat(message);
  if (vat) hits.push(vat);
  const geometry = solveGeometry(message);
  if (geometry) hits.push(geometry);
  const speed = solveSpeed(message);
  if (speed) hits.push(speed);
  const convert = solveConvert(message);
  if (convert) hits.push(convert);

  const calcCue = hasCalcCue(message);
  for (const expression of extractExpressions(message)) {
    if (!calcCue && !/[*/×xX÷^()]/.test(expression)) continue;
    if (/%/.test(message) && hits.some((hit) => hit.kind === "percent" || hit.kind === "vat")) continue;
    if (hits.some((hit) => hit.kind === "quadratic" || hit.kind === "equation" || hit.kind === "system")) continue;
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
  return unique.slice(0, 8);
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
  if (n.length > 320) return false;
  if (/\b(conseil|strategie|business|que faire|pourquoi ouvrir)\b/.test(n) && !/\b(calcule|calcul|resous|combien)\b/.test(n)) {
    return false;
  }
  return (
    /\b(calcule|calcul|combien|resous|resoudre|equation|pourcent|remise|marge|benefice|ohm|tension|resistance|moyenne|tva|aire|perimetre|vitesse|convertis)\b/.test(n) ||
    /%/.test(message) ||
    hits.some((hit) =>
      ["equation", "quadratic", "system", "ohm", "geometry", "speed", "convert", "average", "vat"].includes(
        hit.kind,
      ),
    )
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
  if (/\bmoyenne\b/.test(n) && !solveAverage(message)) {
    return "Pour une moyenne, il faut au moins deux nombres.";
  }
  if (/\b(vitesse|distance|duree)\b/.test(n) && !solveSpeed(message) && /\b(calcule|combien)\b/.test(n)) {
    return "Pour la vitesse, il faut deux grandeurs parmi distance, temps et vitesse, avec leurs unités.";
  }
  if (/\b(aire|perimetre)\b/.test(n) && !solveGeometry(message)) {
    return "Pour l'aire ou le périmètre, il faut les mesures (longueur et largeur, côté, ou rayon).";
  }
  return null;
}
