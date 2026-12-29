/**
 * Routeur d’intention /api/chat — faits live, calendrier, FUNZA, calcul, recherche.
 * Le canal UI reste décidé par routeOkapiTurn ; ici on classe le tour serveur.
 */

import { schoolTurn, type SchoolTurn } from "@/lib/ai/school-turn";
import { shouldServeCalendar } from "@/lib/chat-calendar";
import {
  wantsLiveCurrentFact,
  wantsMathDiagram,
  type OkapiAgentLane,
} from "@/lib/intent";
import { shouldServeComputedAnswer } from "@/lib/okapi-compute";
import { wantsProof } from "@/lib/okapi-reasoning";
import { wantsResearchGrounding } from "@/lib/research-grounding";

export type OkapiChatIntent =
  | "live_fact"
  | "calendar"
  | "school"
  | "compute"
  | "diagram"
  | "vision"
  | "document"
  | "debug"
  | "research"
  | "chat";

export type OkapiChatRoute = {
  intent: OkapiChatIntent;
  debug: boolean;
  proof: boolean;
  liveFact: boolean;
  calendar: boolean;
  school: SchoolTurn | null;
  compute: boolean;
  diagram: boolean;
  research: boolean;
};

export function routeOkapiChat(input: {
  message: string;
  lane?: OkapiAgentLane;
  hasImage?: boolean;
  hasDocument?: boolean;
  debug?: boolean;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}): OkapiChatRoute {
  const message = input.message.trim();
  const lane: OkapiAgentLane = input.lane === "creer" ? "creer" : "conseil";
  const hasImage = Boolean(input.hasImage);
  const hasDocument = Boolean(input.hasDocument);
  const history = input.history ?? [];

  const liveFact = wantsLiveCurrentFact(message);
  const calendar =
    !hasImage && !hasDocument && shouldServeCalendar(message, history);
  const school = schoolTurn(message, history);
  const compute =
    !hasImage && !hasDocument && shouldServeComputedAnswer(message);
  const diagram = !hasImage && wantsMathDiagram(message);
  const research =
    lane === "conseil" &&
    !hasImage &&
    !hasDocument &&
    !wantsMathDiagram(message);
  const proof = wantsProof(message);
  // Le flag debug vient du client (bouton Debug ou message détecté avant l’envoi).
  const debug = Boolean(input.debug);

  let intent: OkapiChatIntent = "chat";
  if (hasImage) intent = "vision";
  else if (hasDocument) intent = "document";
  if (liveFact) intent = "live_fact";
  else if (calendar) intent = "calendar";
  else if (school) intent = "school";
  else if (compute) intent = "compute";
  else if (diagram) intent = "diagram";
  else if (debug) intent = "debug";
  else if (research && wantsResearchGrounding(message)) intent = "research";

  return {
    intent,
    debug,
    proof,
    liveFact,
    calendar,
    school,
    compute,
    diagram,
    research,
  };
}
