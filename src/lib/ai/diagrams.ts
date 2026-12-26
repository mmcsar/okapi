import type { AiReply, RagHit } from "@/lib/ai/types";

function svgUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function card(title: string, body: string) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
  <rect width="960" height="540" rx="28" fill="#f4f7fd"/>
  <rect x="24" y="24" width="912" height="492" rx="24" fill="#ffffff" stroke="#d7e6f8" stroke-width="3"/>
  <text x="48" y="72" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="#16325c">${escapeXml(title)}</text>
  ${body}
  <text x="48" y="492" font-family="Arial, sans-serif" font-size="16" fill="#6d82a6">FUNZA AI · schéma pour comprendre</text>
</svg>`;
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function equationDiagram() {
  return card(
    "Équation : une balance",
    `<rect x="120" y="150" width="280" height="90" rx="16" fill="#d7e7ff"/>
     <rect x="560" y="150" width="280" height="90" rx="16" fill="#d7e7ff"/>
     <text x="260" y="205" text-anchor="middle" font-family="Arial" font-size="32" font-weight="700" fill="#16325c">2x + 4</text>
     <text x="700" y="205" text-anchor="middle" font-family="Arial" font-size="32" font-weight="700" fill="#16325c">0</text>
     <polygon points="480,250 430,330 530,330" fill="#1d6bff"/>
     <rect x="300" y="330" width="360" height="18" rx="8" fill="#16325c"/>
     <text x="480" y="400" text-anchor="middle" font-family="Arial" font-size="22" fill="#16325c">Même opération des deux côtés</text>
     <text x="480" y="440" text-anchor="middle" font-family="Arial" font-size="22" fill="#178a4c">2x = -4  →  x = -2</text>`,
  );
}

function pythagorasDiagram() {
  return card(
    "Triangle rectangle et Pythagore",
    `<polygon points="220,400 220,160 620,400" fill="#eef3fb" stroke="#1d6bff" stroke-width="6"/>
     <rect x="220" y="360" width="40" height="40" fill="none" stroke="#ef4444" stroke-width="4"/>
     <text x="180" y="290" font-family="Arial" font-size="24" fill="#16325c">3</text>
     <text x="400" y="440" font-family="Arial" font-size="24" fill="#16325c">4</text>
     <text x="430" y="260" font-family="Arial" font-size="24" fill="#1d6bff">5</text>
     <text x="680" y="220" font-family="Arial" font-size="22" fill="#16325c">a² + b² = c²</text>
     <text x="680" y="260" font-family="Arial" font-size="22" fill="#16325c">3² + 4² = 5²</text>
     <text x="680" y="300" font-family="Arial" font-size="20" fill="#6d82a6">c = hypoténuse</text>`,
  );
}

function ohmDiagram() {
  return card(
    "Loi d'Ohm",
    `<rect x="180" y="180" width="600" height="180" rx="20" fill="none" stroke="#1d6bff" stroke-width="8"/>
     <rect x="430" y="160" width="100" height="40" rx="8" fill="#16325c"/>
     <text x="480" y="188" text-anchor="middle" font-family="Arial" font-size="20" fill="#ffffff">R</text>
     <circle cx="180" cy="270" r="28" fill="#f59e0b"/>
     <text x="180" y="278" text-anchor="middle" font-family="Arial" font-size="18" fill="#16325c">U</text>
     <text x="480" y="280" text-anchor="middle" font-family="Arial" font-size="28" font-weight="700" fill="#16325c">I →</text>
     <text x="480" y="420" text-anchor="middle" font-family="Arial" font-size="28" fill="#178a4c">U = R × I</text>`,
  );
}

function waterDiagram() {
  return card(
    "Les états de l'eau",
    `<circle cx="200" cy="260" r="70" fill="#93c5fd"/>
     <circle cx="480" cy="260" r="70" fill="#3b82f6"/>
     <circle cx="760" cy="260" r="70" fill="#bfdbfe"/>
     <text x="200" y="268" text-anchor="middle" font-family="Arial" font-size="22" fill="#16325c">Solide</text>
     <text x="480" y="268" text-anchor="middle" font-family="Arial" font-size="22" fill="#ffffff">Liquide</text>
     <text x="760" y="268" text-anchor="middle" font-family="Arial" font-size="22" fill="#16325c">Gaz</text>
     <text x="340" y="200" text-anchor="middle" font-family="Arial" font-size="18" fill="#1d6bff">fusion →</text>
     <text x="620" y="200" text-anchor="middle" font-family="Arial" font-size="18" fill="#1d6bff">vaporisation →</text>
     <text x="480" y="400" text-anchor="middle" font-family="Arial" font-size="22" fill="#16325c">La molécule reste H2O</text>`,
  );
}

function englishDiagram() {
  return card(
    "To be au présent",
    `<rect x="80" y="130" width="240" height="70" rx="14" fill="#d7e7ff"/><text x="200" y="175" text-anchor="middle" font-family="Arial" font-size="24" fill="#16325c">I am</text>
     <rect x="360" y="130" width="240" height="70" rx="14" fill="#d7e7ff"/><text x="480" y="175" text-anchor="middle" font-family="Arial" font-size="24" fill="#16325c">he / she is</text>
     <rect x="640" y="130" width="240" height="70" rx="14" fill="#d7e7ff"/><text x="760" y="175" text-anchor="middle" font-family="Arial" font-size="24" fill="#16325c">they are</text>
     <text x="480" y="280" text-anchor="middle" font-family="Arial" font-size="24" fill="#16325c">She is a student.</text>
     <text x="480" y="330" text-anchor="middle" font-family="Arial" font-size="20" fill="#6d82a6">Elle est élève.</text>
     <text x="480" y="400" text-anchor="middle" font-family="Arial" font-size="22" fill="#178a4c">he / she / it → is</text>`,
  );
}

function dissertationDiagram() {
  return card(
    "Plan de la dissertation",
    `<rect x="80" y="140" width="180" height="80" rx="14" fill="#d7e7ff"/><text x="170" y="188" text-anchor="middle" font-family="Arial" font-size="18" fill="#16325c">Sujet</text>
     <rect x="290" y="140" width="180" height="80" rx="14" fill="#d7e7ff"/><text x="380" y="188" text-anchor="middle" font-family="Arial" font-size="18" fill="#16325c">Problématique</text>
     <rect x="500" y="140" width="180" height="80" rx="14" fill="#d7e7ff"/><text x="590" y="188" text-anchor="middle" font-family="Arial" font-size="18" fill="#16325c">Plan</text>
     <rect x="710" y="140" width="180" height="80" rx="14" fill="#d7e7ff"/><text x="800" y="188" text-anchor="middle" font-family="Arial" font-size="18" fill="#16325c">Rédaction</text>
     <text x="480" y="300" text-anchor="middle" font-family="Arial" font-size="22" fill="#16325c">Introduction → développement → conclusion</text>
     <text x="480" y="360" text-anchor="middle" font-family="Arial" font-size="20" fill="#6d82a6">Chaque partie répond à la question du devoir</text>`,
  );
}

function cultureDiagram() {
  return card(
    "Institutions de la RDC",
    `<rect x="80" y="150" width="240" height="90" rx="16" fill="#d7e7ff"/><text x="200" y="205" text-anchor="middle" font-family="Arial" font-size="20" fill="#16325c">Président</text>
     <rect x="360" y="150" width="240" height="90" rx="16" fill="#d7e7ff"/><text x="480" y="205" text-anchor="middle" font-family="Arial" font-size="20" fill="#16325c">Gouvernement</text>
     <rect x="640" y="150" width="240" height="90" rx="16" fill="#d7e7ff"/><text x="760" y="205" text-anchor="middle" font-family="Arial" font-size="20" fill="#16325c">Parlement</text>
     <text x="200" y="280" text-anchor="middle" font-family="Arial" font-size="16" fill="#6d82a6">Chef de l'État</text>
     <text x="480" y="280" text-anchor="middle" font-family="Arial" font-size="16" fill="#6d82a6">Conduit la politique</text>
     <text x="760" y="280" text-anchor="middle" font-family="Arial" font-size="16" fill="#6d82a6">Vote les lois</text>
     <text x="480" y="380" text-anchor="middle" font-family="Arial" font-size="22" fill="#16325c">Constitution = loi fondamentale</text>`,
  );
}

function genericDiagram(title: string, steps: string[]) {
  const lines = (steps.length ? steps : ["Lire la notion", "Voir un exemple", "S'entraîner"]).slice(0, 4);
  const boxes = lines
    .map((step, index) => {
      const y = 130 + index * 75;
      return `<rect x="80" y="${y}" width="800" height="60" rx="14" fill="#eef3fb"/>
        <circle cx="120" cy="${y + 30}" r="18" fill="#1d6bff"/>
        <text x="120" y="${y + 36}" text-anchor="middle" font-family="Arial" font-size="16" fill="#ffffff">${index + 1}</text>
        <text x="160" y="${y + 38}" font-family="Arial" font-size="20" fill="#16325c">${escapeXml(step.slice(0, 70))}</text>`;
    })
    .join("");
  return card(title.slice(0, 48) || "Schéma de la leçon", boxes);
}

export function localIllustration(message: string, reply: AiReply, sources: RagHit[]) {
  const text = `${message} ${reply.formula ?? ""} ${sources[0]?.title ?? ""} ${sources[0]?.subject ?? ""}`.toLowerCase();
  let svg = genericDiagram(sources[0]?.title ?? "Comprendre la leçon", reply.steps ?? []);
  let alt = "Schéma pédagogique de la leçon";

  if (/equation|équation|2x \+ 4/.test(text)) {
    svg = equationDiagram();
    alt = "Schéma d'une équation comme une balance";
  } else if (/pythagore|hypoténuse|hypotenuse|triangle/.test(text)) {
    svg = pythagorasDiagram();
    alt = "Triangle rectangle 3-4-5";
  } else if (/ohm|tension|résistance|resistance/.test(text)) {
    svg = ohmDiagram();
    alt = "Circuit simple pour la loi d'Ohm";
  } else if (/eau|h2o|fusion|vaporisation/.test(text)) {
    svg = waterDiagram();
    alt = "Les trois états de l'eau";
  } else if (/anglais|english|to be|present simple/.test(text)) {
    svg = englishDiagram();
    alt = "Tableau du verbe to be";
  } else if (/dissertation|problématique|problematique/.test(text)) {
    svg = dissertationDiagram();
    alt = "Les étapes de la dissertation";
  } else if (/culture générale|culture generale|institution|parlement/.test(text)) {
    svg = cultureDiagram();
    alt = "Institutions de la RDC";
  }

  return {
    src: svgUrl(svg),
    alt,
    caption: `${alt}. Observe le schéma, puis relis l'explication.`,
    provider: "funza-local" as const,
  };
}

export function wantsIllustration(message: string, module: string, action?: string) {
  if (module === "analytics") return false;
  if (action === "quiz" || action === "correct" || action === "dictate") return false;
  const text = message.toLowerCase();
  return /image|schéma|schema|dessin|illustre|dessine|montre[- ]moi/.test(text);
}

export function illustrationPrompt(message: string, reply: AiReply, sources: RagHit[], grade: string) {
  const title = sources[0]?.title ?? "la leçon";
  const excerpt = (sources[0]?.excerpt ?? reply.reply).slice(0, 280);
  return [
    "Schéma pédagogique clair pour un élève du secondaire en République démocratique du Congo.",
    `Classe : ${grade}.`,
    `Sujet : ${title}.`,
    `Idée à faire comprendre : ${excerpt}`,
    `Question de l'élève : ${message.slice(0, 180)}`,
    "Style : tableau scolaire, fond clair, légendes en français, flèches simples, peu de texte, aucun visage réaliste, aucune violence.",
  ].join(" ");
}
