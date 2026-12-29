import { routeOkapiChat } from "../src/lib/intent-chat-route";
import { routeOkapiTurn } from "../src/lib/intent-router";

function assert(name: string, ok: boolean, detail: string) {
  if (!ok) {
    throw new Error(`${name}: ${detail}`);
  }
  console.log(`ok  ${name}`);
}

const capitale = routeOkapiTurn({
  message: "Quelle est la capitale de la RDC ?",
  lane: "conseil",
});
assert("capitale-channel", capitale.channel === "chat", capitale.channel);

const image = routeOkapiTurn({
  message: "Crée une image d'un okapi dans la forêt",
  lane: "conseil",
});
assert("image-channel", image.channel === "image", image.channel);

const buildConseil = routeOkapiTurn({
  message: "Crée une app boutique à Kinshasa",
  lane: "conseil",
});
assert("build-conseil", buildConseil.channel === "generate", buildConseil.channel);

const knowledgeCreer = routeOkapiTurn({
  message: "Explique pourquoi Kinshasa est importante",
  lane: "creer",
});
assert("knowledge-not-build", knowledgeCreer.channel === "chat", knowledgeCreer.channel);

const calendar = routeOkapiTurn({
  message: "Donne le calendrier 2026",
  lane: "conseil",
});
assert("calendar-channel", calendar.channel === "calendar", calendar.channel);

const debugChat = routeOkapiTurn({
  message: "Debug : TypeError cannot read properties of undefined",
  lane: "conseil",
});
assert("debug-chat", debugChat.channel === "chat" && debugChat.debug, JSON.stringify(debugChat));

const debugPreview = routeOkapiTurn({
  message: "ça marche pas",
  lane: "creer",
  hasPreview: true,
});
assert("debug-preview", debugPreview.channel === "generate" && debugPreview.debug, JSON.stringify(debugPreview));

const attached = routeOkapiTurn({
  message: "Crée une app boutique",
  lane: "creer",
  hasImage: true,
});
assert("attach-skips-build", attached.channel === "chat" && !attached.build, JSON.stringify(attached));

const chatCapitale = routeOkapiChat({
  message: "Quelle est la capitale de la RDC ?",
  lane: "conseil",
});
assert("chat-research", chatCapitale.intent === "research" && chatCapitale.research, chatCapitale.intent);

const chatGovernor = routeOkapiChat({
  message: "Qui est le gouverneur du Haut-Katanga ?",
  lane: "conseil",
});
assert("chat-live-fact", chatGovernor.liveFact && chatGovernor.intent === "live_fact", chatGovernor.intent);

const chatSchool = routeOkapiChat({
  message: "Explique-moi la photosynthese pour mon devoir",
  lane: "conseil",
});
assert("chat-school", Boolean(chatSchool.school) && chatSchool.intent === "school", chatSchool.intent);

const chatCalc = routeOkapiChat({
  message: "Calcule 15% de 200000 CDF",
  lane: "conseil",
});
assert("chat-compute", chatCalc.compute && chatCalc.intent === "compute", `${chatCalc.intent} compute=${chatCalc.compute}`);

const chatProof = routeOkapiChat({
  message: "Donne la preuve",
  lane: "conseil",
});
assert("chat-proof", chatProof.proof, String(chatProof.proof));

console.log("all intent router checks passed");
