import type { TranslationSchema } from '../../types'

export const deDeepSpace: Pick<TranslationSchema, 'constellations' | 'stars'> = {
  constellations: {
    'Ursa Major': {
      name: 'Großer Bär (Ursa Major)',
      family: 'Ursa Major',
      description:
        'Ein markantes Sternbild des Nordhimmels, das den bekannten Großen Wagen beinhaltet.',
    },
    'Ursa Major (Big Dipper)': {
      name: 'Großer Bär (Ursa Major)',
      family: 'Ursa Major',
      description:
        'Ein markantes Sternbild des Nordhimmels, das den bekannten Großen Wagen beinhaltet.',
    },
    'Ursa Minor': {
      name: 'Kleiner Bär (Ursa Minor)',
      family: 'Ursa Major',
      description:
        'Das Sternbild, in dem sich der Polarstern (Polaris) als Wegweiser nach Norden befindet.',
    },
    'Ursa Minor (Little Dipper)': {
      name: 'Kleiner Bär (Ursa Minor)',
      family: 'Ursa Major',
      description:
        'Das Sternbild, in dem sich der Polarstern (Polaris) als Wegweiser nach Norden befindet.',
    },
    Orion: {
      name: 'Orion (Himmelsjäger)',
      family: 'Orion',
      description:
        'Eines der auffälligsten Sternbilder des Winterhimmels mit den Überriesen Beteigeuze und Rigel.',
    },
    Cassiopeia: {
      name: 'Kassiopeia (Himmels-W)',
      family: 'Perseus',
      description:
        'Ein leicht auffindbares zirkumpolares Sternbild des Nordhimmels in Form eines auffälligen Ws.',
    },
    Cygnus: {
      name: 'Schwan (Cygnus)',
      family: 'Herkules',
      description:
        'Ein ikonisches Sternbild entlang der Milchstraße mit dem Kreuz des Nordens und dem Stern Deneb.',
    },
    'Cygnus (The Swan)': {
      name: 'Schwan (Cygnus)',
      family: 'Herkules',
      description:
        'Ein ikonisches Sternbild entlang der Milchstraße mit dem Kreuz des Nordens und dem Stern Deneb.',
    },
    Scorpius: {
      name: 'Skorpion (Scorpius)',
      family: 'Tierkreis',
      description:
        'Ein prächtiges Sternbild des Südhimmels mit dem feuerroten Überriesen Antares im Zentrum.',
    },
    Crux: {
      name: 'Kreuz des Südens (Crux)',
      family: 'Herkules',
      description:
        'Das kleinste der 88 modernen Sternbilder und der wichtigste Wegweiser der Südhalbkugel.',
    },
    'Crux (Southern Cross)': {
      name: 'Kreuz des Südens (Crux)',
      family: 'Herkules',
      description:
        'Das kleinste der 88 modernen Sternbilder und der wichtigste Wegweiser der Südhalbkugel.',
    },
    Leo: {
      name: 'Löwe (Leo)',
      family: 'Tierkreis',
      description:
        'Ein majestätisches Tierkreissternbild, markiert durch den sichelförmigen Kopf und den Stern Regulus.',
    },
    Gemini: {
      name: 'Zwillinge (Gemini)',
      family: 'Tierkreis',
      description:
        'Ein Tierkreissternbild mit den zwei markanten Zwillingssternen Castor und Pollux.',
    },
    Taurus: {
      name: 'Stier (Taurus)',
      family: 'Tierkreis',
      description:
        'Ein uraltes Sternbild mit den Sternhaufen der Plejaden und Hyaden sowie dem Riesenstern Aldebaran.',
    },
    'Canis Major': {
      name: 'Großer Hund (Canis Major)',
      family: 'Orion',
      description:
        'Sternbild mit Sirius, dem mit Abstand hellsten Stern am gesamten Nachthimmel der Erde.',
    },
  },
  stars: {
    Sirius: {
      name: 'Sirius',
      description:
        'Der hellste Stern am Nachthimmel, ein Doppelsternsystem im Sternbild Großer Hund.',
    },
    Canopus: {
      name: 'Canopus',
      description:
        'Der zweithellste Stern am Nachthimmel, der häufig zur Lageregelung von Raumsonden dient.',
    },
    Arcturus: {
      name: 'Arktur',
      description:
        'Der hellste Stern der nördlichen Himmelshälfte, ein oranger Riese im Sternbild Bärenhüter.',
    },
    Vega: {
      name: 'Wega',
      description:
        'Der hellste Stern im Sternbild Leier und der erste Stern außer der Sonne, der fotografiert wurde.',
    },
    Capella: {
      name: 'Capella',
      description:
        'Der sechsthellste Stern am Nachthimmel und ein Vierfachsternsystem im Sternbild Fuhrmann.',
    },
    Rigel: {
      name: 'Rigel',
      description:
        'Ein blauweißer Überriese im Orion, der über 120.000-mal mehr Licht als unsere Sonne abstrahlt.',
    },
    Procyon: {
      name: 'Prokyon',
      description:
        'Der hellste Stern im Kleinen Hund, ein Doppelstern in nur 11,46 Lichtjahren Distanz.',
    },
    Betelgeuse: {
      name: 'Beteigeuze',
      description:
        'Ein Roter Überriese im Orion, der sich im Endstadium seiner Entwicklung befindet und als Supernova enden wird.',
    },
    Achernar: {
      name: 'Achernar',
      description:
        'Der hellste Stern im Eridanus, bekannt für seine extrem rasche Rotation und starke Abplattung.',
    },
    Hadar: {
      name: 'Hadar (Beta Centauri)',
      description:
        'Ein Dreifachsternsystem im Zentaur und der zweithellste Lichtpunkt des Sternbilds.',
    },
    Altair: {
      name: 'Atair',
      description:
        'Der hellste Stern im Adler, der sich am Äquator außergewöhnlich schnell um die eigene Achse dreht.',
    },
    Acrux: {
      name: 'Acrux',
      description:
        'Der hellste Stern im Kreuz des Südens, ein Mehrfachsternsystem in 320 Lichtjahren Entfernung.',
    },
    Aldebaran: {
      name: 'Aldebaran',
      description:
        'Ein oranger Riesenstern im Stier, der als das feurige Auge des Stiers leuchtet.',
    },
    Spica: {
      name: 'Spica',
      description: 'Der hellste Stern in der Jungfrau, ein spektroskopischer Doppelstern.',
    },
    Antares: {
      name: 'Antares',
      description:
        'Ein Roter Überriese und das Herz des Skorpions, einer der größten mit bloßem Auge sichtbaren Sterne.',
    },
    Pollux: {
      name: 'Pollux',
      description:
        'Ein oranger Riese in den Zwillingen, der von einem massereichen Exoplaneten umkreist wird.',
    },
    Fomalhaut: {
      name: 'Fomalhaut',
      description:
        'Der hellste Stern im Südlichen Fisch, berühmt für seine Trümmerscheibe, das "Auge Saurons".',
    },
    Deneb: {
      name: 'Deneb',
      description:
        'Ein blauweißer Überriese im Schwan und einer der leuchtstärksten bekannten Sterne der Galaxie.',
    },
    Regulus: {
      name: 'Regulus',
      description: 'Der hellste Stern im Löwen und das "Herz des Löwen", ein Vierfachsternsystem.',
    },
    Polaris: {
      name: 'Polarstern (Polaris)',
      description:
        'Der Nordstern, der fast exakt am nördlichen Himmelspol steht und seit Jahrtausenden die Orientierung ermöglicht.',
    },
  },
}
