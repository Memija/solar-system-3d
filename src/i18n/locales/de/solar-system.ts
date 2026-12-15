import type { TranslationSchema } from '../../types'

export const deSolarSystem: Pick<TranslationSchema, 'bodies' | 'spacecraft' | 'comets'> = {
  bodies: {
    Sun: {
      name: 'Sonne',
      description:
        'Die Sonne ist der Stern im Zentrum des Sonnensystems. Sie ist eine nahezu perfekte Kugel aus heißem Plasma, die durch Kernfusion von Wasserstoff zu Helium in ihrem Kern gewaltige Energiemengen in Form von Licht und Wärme abstrahlt.',
    },
    Mercury: {
      name: 'Merkur',
      description:
        'Merkur ist der kleinste Planet im Sonnensystem und der sonnennächste. Für einen Sonnenumlauf benötigt er lediglich 87,97 Erdentage – die kürzeste Umlaufzeit aller Planeten.',
    },
    Venus: {
      name: 'Venus',
      description:
        'Die Venus ist der zweite Planet von der Sonne. Sie besitzt die dichteste Atmosphäre aller terrestrischen Planeten, bestehend aus über 96 % Kohlendioxid, was einen extremen Treibhauseffekt mit 465 °C Oberflächentemperatur verursacht.',
    },
    Earth: {
      name: 'Erde',
      description:
        'Die Erde ist der dritte Planet von der Sonne und der einzige bekannte Himmelskörper, der Leben beherbergt. Rund 71 % ihrer Oberfläche sind von flüssigem Wasser bedeckt.',
    },
    Moon: {
      name: 'Mond',
      description:
        'Der Mond ist der einzige natürliche Satellit der Erde. Er ist der fünftgrößte Mond im Sonnensystem und stabilisiert mit seiner Gravitation die Erdachse.',
    },
    Mars: {
      name: 'Mars',
      description:
        'Der Mars ist der vierte Planet von der Sonne und der zweitkleinste im Sonnensystem. Wegen des Eisenoxids auf seiner Oberfläche als "Roter Planet" bekannt, beherbergt er den höchsten Vulkan (Olympus Mons) und tiefsten Canyon.',
    },
    Phobos: {
      name: 'Phobos',
      description:
        'Phobos ist der innere und größere der beiden natürlichen Satelliten des Mars. Er ist unregelmäßig geformt und umkreist den Mars in extrem geringer Höhe.',
    },
    Deimos: {
      name: 'Deimos',
      description:
        'Deimos ist der kleinere, äußere Marsmond mit einer dicken Regolithschicht, die Einschlagkrater sanft abfedert.',
    },
    Jupiter: {
      name: 'Jupiter',
      description:
        'Jupiter ist der fünfte Planet von der Sonne und der größte im Sonnensystem. Dieser Gasriese besitzt mehr als die zweieinhalbfache Masse aller anderen Planeten zusammen und ist berühmt für seinen Großen Roten Fleck.',
    },
    Io: {
      name: 'Io',
      description:
        'Io ist der innerste der vier Galileischen Monde Jupiters. Mit über 400 aktiven Vulkanen ist er der geologisch aktivste Himmelskörper im gesamten Sonnensystem.',
    },
    Europa: {
      name: 'Europa',
      description:
        'Europa ist der kleinste der vier Galileischen Monde Jupiters. Unter seiner spiegelglatten Eiskruste befindet sich ein riesiger Ozean aus flüssigem Wasser, der als vielversprechender Kandidat für außerirdisches Leben gilt.',
    },
    Ganymede: {
      name: 'Ganymed',
      description:
        'Ganymed ist der größte und massereichste Mond im Sonnensystem, sogar größer als der Planet Merkur. Er ist der einzige bekannte Mond mit einem eigenen Magnetfeld.',
    },
    Callisto: {
      name: 'Kallisto',
      description:
        'Kallisto ist der zweitgrößte Mond Jupiters. Seine uralte Oberfläche weist die höchste Kraterdichte aller bekannten Himmelskörper auf.',
    },
    Saturn: {
      name: 'Saturn',
      description:
        'Saturn ist der sechste Planet von der Sonne und der zweitgrößte im Sonnensystem. Er ist weltberühmt für sein atemberaubendes, filigranes Ringsystem aus Eisteilchen und Gesteinsteilchen.',
    },
    Mimas: {
      name: 'Mimas',
      description:
        'Mimas ist ein Saturnmond, der wegen seines gewaltigen Einschlagkraters Herschel dem "Todesstern" aus Star Wars verblüffend ähnlich sieht.',
    },
    Enceladus: {
      name: 'Enceladus',
      description:
        'Enceladus ist der sechstgrößte Mond des Saturns. Er ist von reinem Wassereis bedeckt, reflektiert nahezu 100 % des Sonnenlichts und schleudert aus Geysiren am Südpol Wasserfontänen ins All.',
    },
    Titan: {
      name: 'Titan',
      description:
        'Titan ist der größte Mond des Saturns und der zweitgrößte im Sonnensystem. Er ist der einzige Mond mit einer dichten Atmosphäre und stabilen Flüssigkeitsseen aus flüssigem Methan und Ethan.',
    },
    Iapetus: {
      name: 'Iapetus',
      description:
        'Iapetus ist der drittgrößte Saturnmond, berühmt für seine kontrastreiche Zweifarbigkeit: Eine Hemisphäre ist kohlschwarz, die andere schneeweiß.',
    },
    Uranus: {
      name: 'Uranus',
      description:
        'Uranus ist der siebte Planet von der Sonne. Die Rotationsachse dieses Eisriesen ist mit 97,77 Grad so stark geneigt, dass er quasi auf seiner Umlaufbahn rollt.',
    },
    Neptune: {
      name: 'Neptun',
      description:
        'Neptun ist der achte und sonnenfernste Planet im Sonnensystem. Der intensiv blaue Eisriese verzeichnet mit über 2.100 km/h die stärksten Winde aller Planeten.',
    },
    Triton: {
      name: 'Triton',
      description:
        'Triton ist der größte Mond des Neptuns und der einzige Großmond im Sonnensystem mit einer retrograden Umlaufbahn entgegen der Rotationsrichtung seines Planeten.',
    },
    Pluto: {
      name: 'Pluto',
      description:
        'Pluto ist ein Zwergplanet im Kuipergürtel jenseits der Neptunbahn. Er war der erste und größte dort entdeckte Himmelskörper.',
    },
    Charon: {
      name: 'Charon',
      description:
        'Charon ist der größte der fünf Monde Plutos. Wegen seiner beachtlichen Masse bilden Pluto und Charon ein Doppel-Zwergplanetensystem.',
    },
    Ceres: {
      name: 'Ceres',
      description:
        'Ceres ist das größte Objekt im Asteroidengürtel zwischen Mars und Jupiter und der einzige Zwergplanet im inneren Sonnensystem.',
    },
    Eris: {
      name: 'Eris',
      description:
        'Eris ist ein massereicher Zwergplanet in der gestreuten Scheibe jenseits des Kuipergürtels, dessen Entdeckung zur Neudefinition des Planetenbegriffs führte.',
    },
    Haumea: {
      name: 'Haumea',
      description:
        'Haumea ist ein Zwergplanet im Kuipergürtel, dessen ellipsoide Form durch eine extrem schnelle Eigendrehung (ein Tag dauert weniger als 4 Stunden) verursacht wird.',
    },
    Makemake: {
      name: 'Makemake',
      description:
        'Makemake ist ein extrem kalter Zwergplanet im Kuipergürtel, der mit gefrorenem Methan und Ethan überzogen ist.',
    },
  },
  spacecraft: {
    'Apollo 11': {
      name: 'Apollo 11',
      description:
        'Die historische amerikanische Raumfahrtmission, die am 20. Juli 1969 mit Neil Armstrong und Buzz Aldrin erstmals Menschen auf den Mond brachte.',
    },
    'Sputnik 1': {
      name: 'Sputnik 1',
      description:
        'Der erste künstliche Erdsatellit der Geschichte, der am 4. Oktober 1957 von der Sowjetunion gestartet wurde und das Raumfahrtzeitalter einläutete.',
    },
    ISS: {
      name: 'Internationale Raumstation (ISS)',
      description:
        'Das größte modulare Forschungslabor im erdnahen Orbit, betrieben von NASA, Roskosmos, JAXA, ESA und CSA.',
    },
    'ISS (International Space Station)': {
      name: 'Internationale Raumstation (ISS)',
      description:
        'Das größte modulare Forschungslabor im erdnahen Orbit, betrieben von NASA, Roskosmos, JAXA, ESA und CSA.',
    },
    'Hubble Space Telescope': {
      name: 'Hubble-Weltraumteleskop',
      description:
        'Das 1990 gestartete Weltraumteleskop revolutionierte mit seinen ikonischen Aufnahmen unser Verständnis des Universums.',
    },
    'Voyager 1': {
      name: 'Voyager 1',
      description:
        '1977 gestartete NASA-Raumsonde zur Erkundung des äußeren Sonnensystems. Sie ist das am weitesten von der Erde entfernte menschengemachte Objekt.',
    },
    JWST: {
      name: 'James-Webb-Weltraumteleskop (JWST)',
      description:
        'Das fortschrittlichste Infrarot-Weltraumteleskop am Lagrange-Punkt L2, das die frühesten Galaxien nach dem Urknall beobachtet.',
    },
    'James Webb Space Telescope': {
      name: 'James-Webb-Weltraumteleskop (JWST)',
      description:
        'Das fortschrittlichste Infrarot-Weltraumteleskop am Lagrange-Punkt L2, das die frühesten Galaxien nach dem Urknall beobachtet.',
    },
    'Cassini-Huygens': {
      name: 'Cassini-Huygens',
      description:
        'Erfolgreiche Raumfahrtmission, die von 2004 bis 2017 das Saturnsystem, seine Ringe und Monde intensiv erforschte.',
    },
    Cassini: {
      name: 'Cassini-Huygens',
      description:
        'Erfolgreiche Raumfahrtmission, die von 2004 bis 2017 das Saturnsystem, seine Ringe und Monde intensiv erforschte.',
    },
    'Voyager 2': {
      name: 'Voyager 2',
      description:
        'Die einzige Raumsonde der Menschheit, die aus nächster Nähe an den beiden Eisriesen Uranus und Neptun vorbeiflog.',
    },
  },
  comets: {
    "Halley's Comet": {
      name: 'Halleyscher Komet',
      description:
        'Der bekannteste periodische Komet, der alle 75–76 Jahre in Erdnähe zurückkehrt und seit über zwei Jahrtausenden dokumentiert wird.',
    },
    'Comet Hale-Bopp': {
      name: 'Komet Hale-Bopp',
      description:
        'Einer der hellsten und meistbeobachteten Kometen des 20. Jahrhunderts, der 18 Monate lang mit bloßem Auge sichtbar war.',
    },
    'Hale-Bopp': {
      name: 'Komet Hale-Bopp',
      description:
        'Einer der hellsten und meistbeobachteten Kometen des 20. Jahrhunderts, der 18 Monate lang mit bloßem Auge sichtbar war.',
    },
  },
}
