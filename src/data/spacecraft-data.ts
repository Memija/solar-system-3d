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
    imageUrl: 'images/800px-Voyager_spacecraft_model.webp',
    links: [
      { title: 'NASA: Voyager 2', url: 'https://voyager.jpl.nasa.gov/' },
      { title: 'Wikipedia: Voyager 2', url: 'https://en.wikipedia.org/wiki/Voyager_2' },
    ],
  },
]
