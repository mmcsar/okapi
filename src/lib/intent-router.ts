/**
 * Routeur d’intention Accueil — une seule décision pour le canal UI.
 * Priorité : pièce jointe → vidéo → image → debug/preview → builder → calendrier → chat.
 */

import { shouldServeCalendar } from "@/lib/chat-calendar";
import {
  wantsAppBuild,
  wantsDebug,
  wantsImageGen,
  wantsVideoGen,
  type OkapiAgentLane,
} from "@/lib/intent";
import { wantsProof } from "@/lib/okapi-reasoning";

export type OkapiTurnChannel =
  | "calendar"
  | "image"
  | "video"
  | "generate"
  | "chat";

export type OkapiTurnRoute = {
  channel: OkapiTurnChannel;
  debug: boolean;
  proof: boolean;
  calendar: boolean;
  build: boolean;
  imageGen: boolean;
  videoGen: boolean;
};

export type OkapiTurnInput = {
  message: string;
  lane?: OkapiAgentLane;
  hasPreview?: boolean;
  hasImage?: boolean;
  hasDocument?: boolean;
  debugArmed?: boolean;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  /** HeyGen est masqué côté Accueil tant que ce drapeau reste faux. */
  videoEnabled?: boolean;
};

export function routeOkapiTurn(input: OkapiTurnInput): OkapiTurnRoute {
  const message = input.message.trim();
  const lane: OkapiAgentLane = input.lane === "creer" ? "creer" : "conseil";
  const hasImage = Boolean(input.hasImage);
  const hasDocument = Boolean(input.hasDocument);
  const hasPreview = Boolean(input.hasPreview);
  const attached = hasImage || hasDocument;
  const proof = wantsProof(message);
  const history = input.history ?? [];

  if (attached) {
    return {
      channel: "chat",
      debug: false,
      proof,
      calendar: false,
      build: false,
      imageGen: false,
      videoGen: false,
    };
  }

  const debug = Boolean(input.debugArmed) || wantsDebug(message);
  const videoGen = Boolean(input.videoEnabled) && wantsVideoGen(message);
  const imageGen = !videoGen && wantsImageGen(message);
  const build =
    !imageGen &&
    !videoGen &&
    (wantsAppBuild(message, hasPreview, lane) || (debug && hasPreview));
  const calendar =
    !videoGen &&
    !imageGen &&
    !build &&
    shouldServeCalendar(message, history);

  let channel: OkapiTurnChannel = "chat";
  if (videoGen) channel = "video";
  else if (imageGen) channel = "image";
  else if (build) channel = "generate";
  else if (calendar) channel = "calendar";

  return {
    channel,
    debug,
    proof,
    calendar,
    build,
    imageGen,
    videoGen,
  };
}
