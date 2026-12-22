// The French and Dutch versions of the Brussels page. Brussels only, by design:
// it is the launch city, and its own residents search in these two languages.
export interface BrusselsTranslation {
  lang: "fr" | "nl";
  dateLocale: string;
  path: string;
  title: string;
  description: string;
  heading: string;
  intro: (total: number) => string[];
  weekendHeading: string;
  weekendEmpty: string;
  allHeading: string;
  explore: string;
}

export const BRUSSELS_TRANSLATIONS: BrusselsTranslation[] = [
  {
    lang: "fr",
    dateLocale: "fr-BE",
    path: "/fr/bruxelles",
    title: "Que faire à Bruxelles ? Agenda des événements · NewFind",
    description: "Concerts, expositions, ateliers et sorties à Bruxelles et aux alentours : l'agenda des prochains jours et du week-end, mis à jour chaque jour.",
    heading: "Que faire à Bruxelles ?",
    intro: (total) => [
      `NewFind rassemble ${total} événements à venir à Bruxelles et dans un rayon de 25 km : concerts, expositions, spectacles, ateliers et rencontres. La consultation est gratuite et ne demande pas de compte.`,
      "Les annonces viennent des organisateurs et d'agendas publics ouverts comme OpenAgenda. Chaque fiche renvoie vers la source d'origine : c'est là qu'il faut vérifier le prix, les places disponibles et les changements de dernière minute. La langue de l'événement peut être le français, le néerlandais ou l'anglais.",
    ],
    weekendHeading: "Ce week-end à Bruxelles",
    weekendEmpty: "Aucun événement n'est encore annoncé pour ce week-end. Voici les prochaines dates.",
    allHeading: "Tous les événements à venir",
    explore: "Voir tous les événements (en anglais)",
  },
  {
    lang: "nl",
    dateLocale: "nl-BE",
    path: "/nl/brussel",
    title: "Wat te doen in Brussel? Evenementenkalender · NewFind",
    description: "Concerten, tentoonstellingen, workshops en uitstappen in en rond Brussel: de agenda voor de komende dagen en het weekend, elke dag bijgewerkt.",
    heading: "Wat te doen in Brussel?",
    intro: (total) => [
      `NewFind verzamelt ${total} komende evenementen in Brussel en binnen een straal van 25 km: concerten, tentoonstellingen, voorstellingen, workshops en ontmoetingen. Bekijken is gratis en je hebt geen account nodig.`,
      "De aankondigingen komen van organisatoren en van open publieke agenda's zoals OpenAgenda. Elke pagina verwijst naar de oorspronkelijke bron: controleer daar de prijs, de beschikbare plaatsen en last-minute wijzigingen. De voertaal kan Nederlands, Frans of Engels zijn.",
    ],
    weekendHeading: "Dit weekend in Brussel",
    weekendEmpty: "Voor dit weekend is nog niets aangekondigd. Dit zijn de volgende data.",
    allHeading: "Alle komende evenementen",
    explore: "Bekijk alle evenementen (in het Engels)",
  },
];

/** hreflang map shared by the three versions of the Brussels page. */
export const BRUSSELS_LANGUAGES: Record<string, string> = {
  en: "/events/brussels",
  ...Object.fromEntries(BRUSSELS_TRANSLATIONS.map((t) => [t.lang, t.path])),
  "x-default": "/events/brussels",
};
