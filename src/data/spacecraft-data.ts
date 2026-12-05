import type { SpacecraftData } from '../types'

export const SpacecraftDataList: SpacecraftData[] = [
  {
    name: 'Apollo 11',
    targetBody: 'Moon',
    launchDate: '1969-07-16T13:32:00Z',
    endDate: '1969-07-24T16:50:35Z',
    distance: 1.1,
    distanceAU: 0.000012,
    eccentricity: 0.0,
    period: 0.005,
    inclination: 0.0,
    color: 0xffffff,
    description:
      'Apollo 11 was the American spaceflight that first landed humans on the Moon. Commander Neil Armstrong and Lunar Module Pilot Buzz Aldrin landed the Apollo Lunar Module Eagle on July 20, 1969. Armstrong became the first person to step onto the lunar surface six hours and 39 minutes later. The event marked a turning point in history and the end of the Space Race.',
    imageUrl: 'images/800px-Aldrin_Apollo_11_original.webp',
    links: [
      {
        title: 'NASA: Apollo 11',
        url: 'https://www.nasa.gov/mission_pages/apollo/missions/apollo11.html',
      },
      { title: 'Wikipedia: Apollo 11', url: 'https://en.wikipedia.org/wiki/Apollo_11' },
    ],
  },
  {
    name: 'Sputnik 1',
    targetBody: 'Earth',
    launchDate: '1957-10-04T19:28:34Z',
    endDate: '1958-01-04T00:00:00Z',
    distance: 2.38,
    distanceAU: 0.0000464,
    eccentricity: 0.05,
    period: 0.04,
    inclination: 65.1,
    color: 0xcccccc,
    description:
      'Sputnik 1 was the first artificial Earth satellite. The Soviet Union launched it into an elliptical low Earth orbit on 4 October 1957. It orbited for three weeks before its batteries died and then orbited silently for two months before it fell back into the atmosphere on the 4th January 1958. Its launch was a major event in the Cold War, and triggered the Space Race.',
    imageUrl: 'images/800px-Sputnik_1_replica.webp',
    links: [
      {
        title: 'NASA: Sputnik 1',
        url: 'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=1957-001B',
      },
      { title: 'Wikipedia: Sputnik 1', url: 'https://en.wikipedia.org/wiki/Sputnik_1' },
    ],
  },
  {
    name: 'ISS (International Space Station)',
    targetBody: 'Earth',
    launchDate: '1998-11-20T06:40:00Z',
    distance: 2.5,
    distanceAU: 0.000045,
    eccentricity: 0.0003, // slightly larger than Earth's radius of 2
    period: 0.05, // fast orbit
    inclination: 51.6,
    color: 0xffffff,
    description:
      'The International Space Station (ISS) is a modular space station in low Earth orbit. The first component, Zarya, was launched on November 20, 1998. It is a multinational collaborative project involving five participating space agencies. It serves as a microgravity and space environment research laboratory in which scientific research is conducted in astrobiology, astronomy, meteorology, physics, and other fields.',
    imageUrl: 'images/800px-International_Space_Station_after_undocking_of_STS-132.webp',
    links: [
      { title: 'NASA: ISS', url: 'https://www.nasa.gov/international-space-station/' },
      { title: 'Wikipedia: ISS', url: 'https://en.wikipedia.org/wiki/International_Space_Station' },
    ],
  },
  {
    name: 'Hubble Space Telescope',
    targetBody: 'Earth',
    launchDate: '1990-04-24T12:33:51Z',
    distance: 2.8,
    distanceAU: 0.000046,
    eccentricity: 0.0002,
    period: 0.06,
    inclination: 28.5,
    color: 0xcccccc,
    description:
      "The Hubble Space Telescope is a space telescope that was launched into low Earth orbit on April 24, 1990 aboard the Space Shuttle Discovery. It remains in operation and is one of the largest and most versatile, well known both as a vital research tool and as a public relations boon for astronomy. The Hubble telescope is named after astronomer Edwin Hubble and is one of NASA's Great Observatories.",
    imageUrl: 'images/800px-HST-SM4.webp',
    links: [
      { title: 'NASA: Hubble', url: 'https://science.nasa.gov/mission/hubble/' },
      { title: 'Wikipedia: Hubble', url: 'https://en.wikipedia.org/wiki/Hubble_Space_Telescope' },
    ],
  },
  {
    name: 'Voyager 1',
    targetBody: 'Earth',
    launchDate: '1977-09-05T12:56:00Z',
    distance: 2.0,
    distanceAU: 0.000045,
    eccentricity: 0, // Starts far out
    period: 0, // Not orbiting
    color: 0xaaaaaa,
    escaping: true,
    speed: 1.5,
    description:
      'Voyager 1 is a space probe launched by NASA on September 5, 1977. Part of the Voyager program to study the outer Solar System, it launched 16 days after its twin, Voyager 2. It is the most distant human-made object from Earth. Its primary mission was to fly by Jupiter and Saturn, and it was the first spacecraft to cross the heliopause and enter interstellar space.',
    imageUrl: 'images/800px-Voyager_spacecraft_model.webp',
    links: [
      { title: 'NASA: Voyager', url: 'https://voyager.jpl.nasa.gov/' },
      { title: 'Wikipedia: Voyager 1', url: 'https://en.wikipedia.org/wiki/Voyager_1' },
    ],
  },
  {
    name: 'James Webb Space Telescope',
    targetBody: 'Earth',
    launchDate: '2021-12-25T12:20:00Z',
    baseLongitude: 1.6385, // Anti-sunward Sun-Earth L2 longitude at launch epoch
    distance: 5.0,
    distanceAU: 0.01,
    eccentricity: 0, // L2 point, further out than Hubble
    period: 1.00001742, // Orbits in lockstep with Earth's sidereal year at Sun-Earth L2
    inclination: 0,
    color: 0xffd700,
    description:
      'The James Webb Space Telescope (JWST) is a space telescope designed primarily to conduct infrared astronomy. Launched on December 25, 2021, it is the largest space telescope in history, offering unprecedented resolution and sensitivity. JWST enables a broad range of investigations across the fields of astronomy and cosmology, such as observation of the first stars and the formation of the first galaxies.',
    imageUrl: 'images/800px-James_Webb_Space_Telescope.webp',
    links: [
      { title: 'NASA: JWST', url: 'https://science.nasa.gov/mission/webb/' },
      { title: 'Wikipedia: JWST', url: 'https://en.wikipedia.org/wiki/James_Webb_Space_Telescope' },
    ],
  },
  {
    name: 'Cassini',
    targetBody: 'Saturn',
    launchDate: '1997-10-15T08:43:00Z',
    endDate: '2017-09-15T11:55:46Z',
    distance: 25,
    distanceAU: 0.008,
    eccentricity: 0,
    period: 0.1,
    color: 0xdddddd,
    description:
      'The Cassini-Huygens space-research mission involved a collaboration between NASA, the European Space Agency (ESA), and the Italian Space Agency (ASI) to send a space probe to study the planet Saturn and its system. The spacecraft arrived at Saturn in 2004 and spent 13 years studying the planet, its rings, and its moons, including releasing the Huygens lander onto Titan.',
    imageUrl: 'images/800px-Cassini_Saturn_Orbit_Insertion.webp',
    links: [
      { title: 'NASA: Cassini', url: 'https://science.nasa.gov/mission/cassini/' },
      { title: 'Wikipedia: Cassini', url: 'https://en.wikipedia.org/wiki/Cassini%E2%80%93Huygens' },
    ],
  },
  {
    name: 'Voyager 2',
    targetBody: 'Earth',
    launchDate: '1977-08-20T14:29:44Z',
    distance: 2.0,
    distanceAU: 0.000045,
    eccentricity: 0, // Starts far out
    period: 0, // Not orbiting
    color: 0x8888aa,
    escaping: true,
    speed: 1.4,
    description:
      'Voyager 2 is a space probe launched by NASA on August 20, 1977, to study the outer planets. It remains the only spacecraft to have visited either of the ice giants, Uranus and Neptune. It successfully completed close flybys of Jupiter, Saturn, Uranus, and Neptune, capturing detailed images and scientific data before joining its twin in interstellar space.',
    imageUrl: 'images/800px-Voyager_spacecraft_model.webp',
    links: [
      { title: 'NASA: Voyager 2', url: 'https://voyager.jpl.nasa.gov/' },
      { title: 'Wikipedia: Voyager 2', url: 'https://en.wikipedia.org/wiki/Voyager_2' },
    ],
  },
]
