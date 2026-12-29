import type { VaultKind } from "@/lib/okapi-vault";

export type VaultTemplateId =
  | "contrat-prestation"
  | "contrat-bail"
  | "contrat-travail"
  | "facture"
  | "facture-proforma"
  | "rapport-mensuel"
  | "rapport-financier"
  | "procedure-interne"
  | "correspondance-admin"
  | "relance-client"
  | "fiche-poste"
  | "note-juridique";

export type VaultTemplate = {
  id: VaultTemplateId;
  kind: VaultKind;
  title: string;
  summary: string;
  body: string;
};

export const VAULT_TEMPLATES: VaultTemplate[] = [
  {
    id: "contrat-prestation",
    kind: "contrat",
    title: "Contrat de prestation",
    summary: "Mission, livrables, prix CDF, délais, validation.",
    body: `CONTRAT DE PRESTATION DE SERVICES

Entre les soussignés :

1. [NOM DU PRESTATAIRE], [forme juridique], RCCM [n°], NIF [n°], siège à [adresse], représenté par [nom, qualité], ci-après « le Prestataire » ;

2. [NOM DU CLIENT], [forme juridique], RCCM [n°], NIF [n°], siège à [adresse], représenté par [nom, qualité], ci-après « le Client ».

Article 1 — Objet
Le Prestataire s’engage à réaliser : [description de la mission].

Article 2 — Livrables
[liste des livrables, formats, et critères d’acceptation].

Article 3 — Durée
Le présent contrat prend effet le [date] et prend fin le [date], sauf renouvellement écrit.

Article 4 — Prix et paiement
Le prix est fixé à [montant] [CDF/USD], [HT/TTC].
Paiement : [acompte, solde, Mobile Money / banque], échéance [délai].
Tout retard de paiement peut entraîner une pénalité de [taux] par [période], après mise en demeure.

Article 5 — Obligations
Le Prestataire exécute la mission avec diligence. Le Client fournit les informations et accès nécessaires.

Article 6 — Confidentialité
Chaque partie garde confidentielles les informations reçues, sauf obligation légale.

Article 7 — Résiliation
En cas de manquement grave non réparé sous [nombre] jours après mise en demeure, l’autre partie peut résilier.

Article 8 — Droit applicable
Droit de la République démocratique du Congo. Litige : tentative amiable, puis juridiction de [ville].

Fait à [ville], le [date], en deux exemplaires.

Le Prestataire                         Le Client
[nom, signature]                       [nom, signature]

Brouillon Okapi — à vérifier et valider avant signature.`,
  },
  {
    id: "contrat-bail",
    kind: "contrat",
    title: "Contrat de bail commercial",
    summary: "Local, loyer, dépôt, charges, durée, état des lieux.",
    body: `CONTRAT DE BAIL COMMERCIAL

Bailleur : [nom], pièce d’identité [n°], domicile [adresse].
Preneur : [nom / société], RCCM [n°], siège [adresse].

Article 1 — Local
Le Bailleur loue au Preneur le local situé à [adresse complète, commune, ville], destiné à [activité].

Article 2 — Durée
Bail de [durée] à compter du [date], renouvelable selon accord écrit.

Article 3 — Loyer
Loyer mensuel : [montant] [CDF/USD], payable le [jour] de chaque mois par [mode].
Dépôt de garantie : [montant], restitué en fin de bail sous réserve de l’état des lieux.

Article 4 — Charges
[électricité, eau, gardiennage, taxes] à la charge de [Bailleur/Preneur].

Article 5 — Usage
Le Preneur use du local en bon père de famille et respecte le voisinage. Sous-location interdite sauf accord écrit.

Article 6 — Entretien
Menues réparations : Preneur. Grosses réparations : Bailleur, sauf dégradation imputable au Preneur.

Article 7 — État des lieux
Un état des lieux contradictoire est établi à l’entrée et à la sortie.

Article 8 — Résiliation
Préavis de [nombre] mois. Résiliation anticipée selon manquement grave après mise en demeure.

Fait à [ville], le [date].

Le Bailleur                            Le Preneur

Brouillon Okapi — à vérifier et valider avant signature.`,
  },
  {
    id: "contrat-travail",
    kind: "contrat",
    title: "Contrat de travail",
    summary: "Poste, rémunération, durée, congés, confidentialité.",
    body: `CONTRAT DE TRAVAIL

Employeur : [raison sociale], RCCM [n°], siège [adresse], représenté par [nom, qualité].
Travailleur : [nom complet], né(e) le [date] à [lieu], pièce d’identité [n°], domicile [adresse].

Article 1 — Engagement
Le Travailleur est engagé en qualité de [intitulé du poste], à compter du [date].
Lieu de travail : [ville / site]. Période d’essai : [durée], si applicable.

Article 2 — Fonctions
[missions principales]. Le Travailleur rend compte à [responsable].

Article 3 — Durée du travail
[horaire hebdomadaire], selon l’organisation du service.

Article 4 — Rémunération
Salaire mensuel brut : [montant] [CDF/USD], payable le [jour].
Avantages : [transport, logement, prime], le cas échéant.

Article 5 — Congés
Congés selon la réglementation en vigueur et le règlement intérieur.

Article 6 — Obligations
Le Travailleur respecte les consignes de sécurité, la confidentialité et les procédures internes.

Article 7 — Fin du contrat
Rupture selon le droit du travail applicable en RDC et les clauses du présent contrat.

Fait à [ville], le [date], en deux exemplaires.

L’Employeur                            Le Travailleur

Brouillon Okapi — à vérifier par les RH / un conseil compétent avant signature.`,
  },
  {
    id: "facture",
    kind: "facture",
    title: "Facture",
    summary: "Client, lignes, TVA, total CDF, échéance, paiement.",
    body: `FACTURE

Émetteur
[raison sociale]
RCCM [n°] · NIF [n°]
[adresse] · [téléphone] · [e-mail]

Client
[nom / raison sociale]
[adresse]
NIF [n° si applicable]

Facture n° : [numéro]
Date : [date]
Échéance : [date]
Référence commande / contrat : [référence]

Désignation                         Qté     P.U.        Montant
[article ou prestation]             [qté]   [prix]      [total ligne]
[article ou prestation]             [qté]   [prix]      [total ligne]

Sous-total HT                                         [montant]
TVA [taux si applicable]                              [montant]
Total TTC                                             [montant] [CDF/USD]

Mode de paiement : [Mobile Money / banque / caisse]
Coordonnées : [numéro ou compte]
Conditions : paiement à [délai]. Pénalité de retard : [taux], après rappel.

Arrêtée la présente facture à la somme de [montant en lettres].

Brouillon Okapi — montants à vérifier par le comptable avant émission.`,
  },
  {
    id: "facture-proforma",
    kind: "facture",
    title: "Facture proforma",
    summary: "Offre chiffrée avant commande, validité, conditions.",
    body: `FACTURE PROFORMA

Émetteur : [raison sociale], RCCM [n°], NIF [n°], [adresse]
Client : [nom], [adresse]
Proforma n° : [numéro]
Date : [date]
Validité : [nombre] jours

Désignation                         Qté     P.U.        Montant
[article ou prestation]             [qté]   [prix]      [total]

Total estimé                                          [montant] [CDF/USD]

Cette proforma ne vaut pas facture définitive.
Acompte éventuel : [montant / pourcentage].
Délai d’exécution après accord : [délai].
Mode de paiement : [mode].

Brouillon Okapi — à valider avant envoi au client.`,
  },
  {
    id: "rapport-mensuel",
    kind: "rapport",
    title: "Rapport mensuel de direction",
    summary: "Résultats, écarts, risques, décisions, prochaines actions.",
    body: `RAPPORT MENSUEL DE DIRECTION

Organisation : [nom]
Période : [mois année]
Rédigé par : [nom, fonction]
Date : [date]
Destinataires : Direction / Conseil

1. Synthèse
[5 à 8 lignes : ce qui a marché, ce qui bloque, décision attendue]

2. Résultats par service
- Commercial : [CA, commandes, clients actifs]
- Opérations : [volumes, incidents, délais]
- Finance : [recettes, dépenses, trésorerie]
- RH : [effectif, absences, recrutements]
- Autre : [service]

3. Comparaison avec le mois précédent
Indicateur          Mois précédent     Mois en cours     Écart
[indicateur]        [valeur]           [valeur]          [valeur]
[indicateur]        [valeur]           [valeur]          [valeur]

4. Problèmes identifiés
1. [problème, impact, cause probable]
2. [problème, impact, cause probable]

5. Risques
[risque, probabilité, mesure déjà prise]

6. Recommandations
1. [action, responsable, échéance]
2. [action, responsable, échéance]

7. Décisions demandées
[décision 1]
[décision 2]

8. Ordre du jour proposé pour la réunion de direction
1. [point]
2. [point]
3. [point]

Brouillon Okapi — chiffres à recouper avec les rapports de services avant diffusion.`,
  },
  {
    id: "rapport-financier",
    kind: "rapport",
    title: "Rapport financier mensuel",
    summary: "Recettes, dépenses, écarts, bénéfice, points à contrôler.",
    body: `RAPPORT FINANCIER MENSUEL

Organisation : [nom]
Période : [mois année]
Préparé par : [comptable / service finance]
Date : [date]

1. Recettes
Poste                         Montant [CDF/USD]
[ventes / prestations]        [montant]
[autres recettes]             [montant]
Total recettes                [montant]

2. Dépenses
Poste                         Montant [CDF/USD]
[achats]                      [montant]
[salaires]                    [montant]
[loyer / charges]             [montant]
[autres dépenses]             [montant]
Total dépenses                [montant]

3. Résultat
Bénéfice / perte              [montant]
Marge                         [pourcentage si calculé]

4. Écarts par rapport au budget ou au mois précédent
[écart, montant, explication]

5. Trésorerie
Solde d’ouverture             [montant]
Solde de clôture              [montant]
Créances clients              [montant]
Dettes fournisseurs           [montant]

6. Points à vérifier
- pièces manquantes : [liste]
- écritures à confirmer : [liste]
- paiements en attente : [liste]

7. Commentaire
[lecture utile pour la direction]

Les totaux doivent être recalculés et validés par le comptable. Ce document est un brouillon de travail.`,
  },
  {
    id: "procedure-interne",
    kind: "procedure",
    title: "Procédure interne",
    summary: "Objectif, responsables, étapes, contrôles, documents liés.",
    body: `PROCÉDURE INTERNE

Titre : [nom de la procédure]
Code : [référence]
Version : [n°]
Date d’effet : [date]
Propriétaire : [fonction]
Périmètre : [service / site]

1. Objet
[pourquoi cette procédure existe]

2. Champ d’application
[qui l’applique, dans quels cas]

3. Définitions
[termes utiles]

4. Responsabilités
- [rôle] : [responsabilité]
- [rôle] : [responsabilité]

5. Étapes
1. [étape, acteur, délai]
2. [étape, acteur, délai]
3. [étape, acteur, délai]
4. Contrôle : [qui vérifie quoi]
5. Archivage : [où, combien de temps]

6. Documents et outils
[formulaires, fichiers, systèmes]

7. Indicateurs
[délai, taux d’erreur, volume]

8. Exceptions
[cas particuliers et autorité compétente]

Brouillon Okapi — à relire par le responsable du service avant diffusion.`,
  },
  {
    id: "correspondance-admin",
    kind: "correspondance",
    title: "Correspondance administrative",
    summary: "Courrier officiel : en-tête, objet, références, formule.",
    body: `[RÉPUBLIQUE / INSTITUTION / ORGANISATION]
[service émetteur]
[adresse]
[téléphone / e-mail]

[ville], le [date]

N/Réf. : [référence]
V/Réf. : [référence du destinataire, si connue]

À
[titre du destinataire]
[institution]
[ville]

Objet : [objet précis du courrier]

Monsieur le [titre] / Madame la [titre],

[paragraphe d’introduction : motif du courrier]

[paragraphe de développement : faits, demande, pièces jointes]

[paragraphe de conclusion : suite attendue, délai si utile]

Je vous prie d’agréer, [formule de courtoisie adaptée], l’expression de ma considération distinguée.

[nom]
[fonction]
[signature]
[cachet]

Pièces jointes :
- [pièce 1]
- [pièce 2]

Brouillon Okapi — l’agent vérifie le fond, la forme et les références avant envoi.`,
  },
  {
    id: "relance-client",
    kind: "correspondance",
    title: "Relance client",
    summary: "Facture impayée ou commande non renouvelée.",
    body: `RELANCE CLIENT

[raison sociale]
[ville], le [date]

À l’attention de [nom du client]

Objet : [relance facture n° … / reprise de commande]

Madame, Monsieur,

Sauf erreur de notre part, [la facture n° … d’un montant de … / votre dernière commande du …] reste [impayée / sans renouvellement] à ce jour.

Nous vous remercions de bien vouloir [régulariser le paiement / nous indiquer vos besoins] avant le [date].
Coordonnées de paiement : [Mobile Money / banque].

Pour toute question, contactez [nom, téléphone].

Nous restons à votre disposition.

[nom]
[fonction]
[entreprise]

Brouillon Okapi — vérifier le solde réel avant envoi.`,
  },
  {
    id: "fiche-poste",
    kind: "autre",
    title: "Fiche de poste",
    summary: "Mission, activités, compétences, rattachement.",
    body: `FICHE DE POSTE

Intitulé : [poste]
Service : [service]
Lieu : [ville / site]
Rattachement : [responsable]
Type : [CDI / CDD / stage]

1. Mission
[raison d’être du poste]

2. Activités principales
- [activité]
- [activité]
- [activité]

3. Compétences
- Savoirs : [liste]
- Savoir-faire : [liste]
- Savoir-être : [liste]

4. Moyens
[outils, accès, budget éventuel]

5. Indicateurs
[ce qui permet de suivre la tenue du poste]

6. Conditions
[horaires, déplacements, contraintes]

Brouillon Okapi — à valider par les RH et le responsable hiérarchique.`,
  },
  {
    id: "note-juridique",
    kind: "juridique",
    title: "Note juridique interne",
    summary: "Question, faits, textes disponibles, analyse, réserve.",
    body: `NOTE JURIDIQUE INTERNE

Destinataire : [direction / service]
Auteur : [nom]
Date : [date]
Objet : [question posée]
Confidentialité : interne

1. Question
[formulation précise]

2. Faits utiles
[faits établis, pièces consultées]

3. Références disponibles
[contrat, procédure, texte, correspondance — uniquement ce qui est dans le dossier]

4. Analyse
[lecture des clauses ou règles applicables aux faits]

5. Risques
[risque, gravité, point d’attention]

6. Options
1. [option]
2. [option]

7. Réserve
Cette note est un document de travail. Elle ne remplace pas l’avis d’un conseil juridique habilité. Les textes et faits doivent être vérifiés avant toute décision.

Brouillon Okapi — à valider avant diffusion.`,
  },
];

export function getVaultTemplate(id: string | null | undefined) {
  return VAULT_TEMPLATES.find((item) => item.id === id) ?? null;
}
