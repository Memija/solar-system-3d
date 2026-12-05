import type { CometData } from '../types'

export const CometDataList: CometData[] = [
  {
    name: "Halley's Comet",
    baseLongitude: 1.15665,
    radius: 0.1,
    displayRadius: 0.00086,
    distanceAU: 17.834,
    semiMajorAxis: 180, // roughly scaled for visibility
    eccentricity: 0.96714,
    period: 75.464,
    inclination: 162.26,
    argumentOfPeriapsis: 111.33,
    longitudeOfAscendingNode: 58.42,
    color: 0xffffff,
    description:
      "Halley's Comet or Comet Halley, officially designated 1P/Halley, is a short-period comet visible from Earth every 75-76 years. Halley is the only known short-period comet that is regularly visible to the naked eye from Earth.",
    imageUrl: 'images/800px-Lspn_comet_halley.webp',
    links: [
      {
        title: "NASA: Halley's Comet",
        url: 'https://science.nasa.gov/solar-system/comets/1p-halley/',
      },
      { title: "Wikipedia: Halley's Comet", url: 'https://en.wikipedia.org/wiki/Halley%27s_Comet' },
    ],
  },
  {
    name: 'Hale-Bopp',
    baseLongitude: 0.0073187,
    radius: 0.3,
    displayRadius: 0.0047,
    distanceAU: 177.41,
    semiMajorAxis: 300,
    eccentricity: 0.99485,
    period: 2363.1,
    inclination: 89.43,
    argumentOfPeriapsis: 130.59,
    longitudeOfAscendingNode: 282.47,
    color: 0xccffff,
    description:
      'Comet Hale-Bopp (formally designated C/1995 O1) was perhaps the most widely observed comet of the 20th century and one of the brightest seen for many decades. It was visible to the naked eye for a record 18 months.',
    imageUrl: 'images/800px-Comet_Hale-Bopp_1995O1.webp',
    links: [
      { title: 'Wikipedia: Comet Hale-Bopp', url: 'https://en.wikipedia.org/wiki/Comet_Hale-Bopp' },
    ],
  },
]
