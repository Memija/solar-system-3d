import type { TranslationSchema } from '../../types'

export const enSolarSystem: Pick<TranslationSchema, 'bodies' | 'spacecraft' | 'comets'> = {
  bodies: {
    Sun: {
      name: 'Sun',
      description:
        'The Sun is the star at the center of the Solar System. It is a nearly perfect sphere of hot plasma, heated to incandescence by nuclear fusion reactions in its core, radiating energy mainly as light and infrared radiation.',
    },
    Mercury: {
      name: 'Mercury',
      description:
        "Mercury is the smallest planet in the Solar System and the closest to the Sun. Its orbit around the Sun takes 87.97 Earth days, the shortest of all the Sun's planets.",
    },
    Venus: {
      name: 'Venus',
      description:
        'Venus is the second planet from the Sun. It has the densest atmosphere of all four terrestrial planets, consisting of more than 96% carbon dioxide, producing a runaway greenhouse effect.',
    },
    Earth: {
      name: 'Earth',
      description:
        "Earth is the third planet from the Sun and the only astronomical object known to harbor life. About 29% of Earth's surface is land, with the remaining 71% covered with water.",
    },
    Moon: {
      name: 'Moon',
      description:
        "The Moon is Earth's only natural satellite. It is the fifth largest satellite in the Solar System and the largest relative to its host planet.",
    },
    Mars: {
      name: 'Mars',
      description:
        'Mars is the fourth planet from the Sun and the second-smallest planet in the Solar System. It carries the name of the Roman god of war and is often called the "Red Planet" due to iron oxide on its surface.',
    },
    Phobos: {
      name: 'Phobos',
      description:
        'Phobos is the innermost and larger of the two natural satellites of Mars. It is a small, irregularly shaped object orbiting very close to Mars.',
    },
    Deimos: {
      name: 'Deimos',
      description:
        'Deimos is the smaller and outer of the two natural satellites of Mars. It has an average radius of 6.2 km and takes 30.3 hours to orbit Mars.',
    },
    Jupiter: {
      name: 'Jupiter',
      description:
        'Jupiter is the fifth planet from the Sun and the largest in the Solar System. It is a gas giant with a mass more than two and a half times that of all the other planets combined.',
    },
    Io: {
      name: 'Io',
      description:
        'Io is the innermost of the four Galilean moons of Jupiter. With over 400 active volcanoes, it is the most geologically active object in the Solar System.',
    },
    Europa: {
      name: 'Europa',
      description:
        'Europa is the smallest of the four Galilean moons orbiting Jupiter. It has a smooth ice surface with subsurface liquid water ocean that may harbor extraterrestrial life.',
    },
    Ganymede: {
      name: 'Ganymede',
      description:
        'Ganymede is the largest and most massive moon of Jupiter and the Solar System. It is larger than the planet Mercury and the only moon known to have its own magnetic field.',
    },
    Callisto: {
      name: 'Callisto',
      description:
        'Callisto is the second-largest moon of Jupiter and the third-largest in the Solar System. Its surface is the most heavily cratered of any known object in the Solar System.',
    },
    Saturn: {
      name: 'Saturn',
      description:
        'Saturn is the sixth planet from the Sun and the second-largest in the Solar System, after Jupiter. It is famous for its prominent, breathtaking planetary ring system.',
    },
    Mimas: {
      name: 'Mimas',
      description:
        'Mimas is a moon of Saturn known for its gigantic impact crater, Herschel, giving it an appearance strikingly reminiscent of the Death Star.',
    },
    Enceladus: {
      name: 'Enceladus',
      description:
        'Enceladus is the sixth-largest moon of Saturn. It is covered by fresh, clean ice, reflecting almost 100% of sunlight, and features water cryovolcanoes at its south pole.',
    },
    Titan: {
      name: 'Titan',
      description:
        'Titan is the largest moon of Saturn and the second-largest natural satellite in the Solar System. It is the only known moon with a dense atmosphere and stable surface hydrocarbon liquid lakes.',
    },
    Iapetus: {
      name: 'Iapetus',
      description:
        'Iapetus is the third-largest moon of Saturn, famous for its dramatic two-tone coloration, with one hemisphere dark as coal and the other bright as snow.',
    },
    Uranus: {
      name: 'Uranus',
      description:
        'Uranus is the seventh planet from the Sun. It has the third-largest planetary radius and fourth-largest planetary mass in the Solar System, with an extreme axial tilt of 97.77 degrees.',
    },
    Neptune: {
      name: 'Neptune',
      description:
        'Neptune is the eighth and farthest-known Solar planet from the Sun. It is 17 times the mass of Earth and features the fastest winds in the Solar System, exceeding 2,100 km/h.',
    },
    Triton: {
      name: 'Triton',
      description:
        "Triton is the largest natural satellite of Neptune and the only large moon in the Solar System with a retrograde orbit, moving in the opposite direction of its planet's rotation.",
    },
    Pluto: {
      name: 'Pluto',
      description:
        'Pluto is a dwarf planet in the Kuiper belt, a ring of bodies beyond the orbit of Neptune. It was the first and largest Kuiper belt object discovered.',
    },
    Charon: {
      name: 'Charon',
      description:
        'Charon is the largest of the five known natural satellites of the dwarf planet Pluto. It is so massive relative to Pluto that the two form a binary dwarf planet system.',
    },
    Ceres: {
      name: 'Ceres',
      description:
        'Ceres is the largest astronomical object in the asteroid belt between the orbits of Mars and Jupiter. It is the only dwarf planet located in the inner Solar System.',
    },
    Eris: {
      name: 'Eris',
      description:
        'Eris is the most massive and second-largest known dwarf planet in the Solar System. It is a trans-Neptunian object located in the scattered disc.',
    },
    Haumea: {
      name: 'Haumea',
      description:
        "Haumea is a dwarf planet located beyond Neptune's orbit. Its elongated, ellipsoidal shape is caused by its exceptionally rapid rotation (a day lasts less than 4 hours).",
    },
    Makemake: {
      name: 'Makemake',
      description:
        'Makemake is a dwarf planet and perhaps the second-largest Kuiper belt object in the classical population, with an extremely cold surface coated in frozen methane and ethane.',
    },
  },
  spacecraft: {
    'Apollo 11': {
      name: 'Apollo 11',
      description:
        'Apollo 11 was the American spaceflight that first landed humans on the Moon. Commander Neil Armstrong and Lunar Module Pilot Buzz Aldrin landed the Apollo Lunar Module Eagle on July 20, 1969.',
    },
    'Sputnik 1': {
      name: 'Sputnik 1',
      description:
        'Sputnik 1 was the first artificial Earth satellite. The Soviet Union launched it into an elliptical low Earth orbit on 4 October 1957, inaugurating the Space Age.',
    },
    ISS: {
      name: 'International Space Station (ISS)',
      description:
        'The International Space Station is the largest modular space station in low Earth orbit. A multinational collaborative project between NASA, Roscosmos, JAXA, ESA, and CSA.',
    },
    'ISS (International Space Station)': {
      name: 'International Space Station (ISS)',
      description:
        'The International Space Station is the largest modular space station in low Earth orbit. A multinational collaborative project between NASA, Roscosmos, JAXA, ESA, and CSA.',
    },
    'Hubble Space Telescope': {
      name: 'Hubble Space Telescope',
      description:
        'The Hubble Space Telescope is a space telescope that was launched into low Earth orbit in 1990 and remains in operation, transforming our understanding of the cosmos.',
    },
    'Voyager 1': {
      name: 'Voyager 1',
      description:
        'Voyager 1 is a space probe launched by NASA in 1977. Part of the Voyager program to study the outer Solar System, it is the most distant human-made object from Earth.',
    },
    JWST: {
      name: 'James Webb Space Telescope (JWST)',
      description:
        'The James Webb Space Telescope is a space telescope designed primarily to conduct infrared astronomy. Orbiting the Sun-Earth L2 Lagrange point, it observes the earliest galaxies.',
    },
    'James Webb Space Telescope': {
      name: 'James Webb Space Telescope (JWST)',
      description:
        'The James Webb Space Telescope is a space telescope designed primarily to conduct infrared astronomy. Orbiting the Sun-Earth L2 Lagrange point, it observes the earliest galaxies.',
    },
    'Cassini-Huygens': {
      name: 'Cassini-Huygens',
      description:
        'Cassini-Huygens was a flagship-class space probe mission sent to the Saturn system. It extensively studied Saturn, its rings, and its moons between 2004 and 2017.',
    },
    Cassini: {
      name: 'Cassini-Huygens',
      description:
        'Cassini-Huygens was a flagship-class space probe mission sent to the Saturn system. It extensively studied Saturn, its rings, and its moons between 2004 and 2017.',
    },
    'Voyager 2': {
      name: 'Voyager 2',
      description:
        'Voyager 2 is a space probe launched by NASA in 1977. It is the only spacecraft to have visited both ice giant planets: Uranus and Neptune.',
    },
  },
  comets: {
    "Halley's Comet": {
      name: "Halley's Comet",
      description:
        "Halley's Comet is arguably the most famous comet. It is a periodic comet that returns to Earth's vicinity every 75–76 years, having been observed by astronomers for over two millennia.",
    },
    'Comet Hale-Bopp': {
      name: 'Comet Hale-Bopp',
      description:
        'Comet Hale-Bopp was one of the most widely observed comets of the 20th century and one of the brightest seen for many decades, remaining visible to the naked eye for a record 18 months.',
    },
    'Hale-Bopp': {
      name: 'Comet Hale-Bopp',
      description:
        'Comet Hale-Bopp was one of the most widely observed comets of the 20th century and one of the brightest seen for many decades, remaining visible to the naked eye for a record 18 months.',
    },
  },
}
