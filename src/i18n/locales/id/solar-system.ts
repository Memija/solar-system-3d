import type { TranslationSchema } from '../../types'

export const idSolarSystem: Pick<TranslationSchema, 'bodies' | 'spacecraft' | 'comets'> = {
  bodies: {
    Sun: {
      name: 'Matahari',
      description:
        'Matahari adalah bintang di pusat Tata Surya. Bola plasma panas yang hampir bulat sempurna ini menghasilkan energi melalui fusi nuklir hidrogen menjadi helium di intinya, memancarkan cahaya dan radiasi panas yang menopang kehidupan di Bumi.',
    },
    Mercury: {
      name: 'Merkurius',
      description:
        'Merkurius adalah planet terkecil di Tata Surya dan yang paling dekat dengan Matahari. Orbitnya mengelilingi Matahari hanya berlangsung 87,97 hari Bumi, tercepat di antara semua planet.',
    },
    Venus: {
      name: 'Venus',
      description:
        'Venus adalah planet kedua dari Matahari. Memiliki atmosfer terpadat di antara planet kebumian yang terdiri lebih dari 96% karbon dioksida, menghasilkan efek rumah kaca ekstrem dengan suhu permukaan mencapai 465°C.',
    },
    Earth: {
      name: 'Bumi',
      description:
        'Bumi adalah planet ketiga dari Matahari dan satu-satunya objek astronomi yang diketahui menampung kehidupan. Sekitar 71% permukaannya tertutup air dan dilindungi oleh magnetosfer yang kuat.',
    },
    Moon: {
      name: 'Bulan',
      description:
        'Bulan adalah satu-satunya satelit alami Bumi. Merupakan satelit terbesar kelima di Tata Surya dan terbesar relatif terhadap ukuran planet induknya.',
    },
    Mars: {
      name: 'Mars',
      description:
        'Mars adalah planet keempat dari Matahari dan planet terkecil kedua di Tata Surya. Disebut "Planet Merah" karena limpahan besi oksida di permukaannya, Mars memiliki gunung berapi terbesar (Olympus Mons) dan ngarai terdalam di Tata Surya.',
    },
    Phobos: {
      name: 'Phobos',
      description:
        'Phobos adalah satelit alami terdalam dan terbesar dari dua bulan Mars. Berbentuk tidak beraturan dan mengorbit sangat dekat dengan permukaan Mars.',
    },
    Deimos: {
      name: 'Deimos',
      description:
        'Deimos adalah satelit alami terluar dan lebih kecil dari Mars. Memiliki permukaan berkawah halus tertutup lapisan regolit tebal.',
    },
    Jupiter: {
      name: 'Yupiter',
      description:
        'Yupiter adalah planet kelima dari Matahari dan yang terbesar di Tata Surya. Raksasa gas ini memiliki massa lebih dari dua setengah kali massa semua planet lain digabungkan dan memiliki Bintik Merah Raksasa legendaris.',
    },
    Io: {
      name: 'Io',
      description:
        'Io adalah satelit terdekat dari empat bulan Galileo Yupiter. Dengan lebih dari 400 gunung berapi aktif, Io adalah objek paling aktif secara geologis di seluruh Tata Surya.',
    },
    Europa: {
      name: 'Europa',
      description:
        'Europa adalah satelit Galileo terkecil yang mengorbit Yupiter. Permukaannya tersusun dari lapisan es halus dengan lautan air cair bawah tanah yang menjadi target utama pencarian kehidupan luar angkasa.',
    },
    Ganymede: {
      name: 'Ganimede',
      description:
        'Ganimede adalah bulan terbesar dan paling masif di Tata Surya, bahkan lebih besar daripada planet Merkurius. Merupakan satu-satunya bulan yang memiliki medan magnet internal sendiri.',
    },
    Callisto: {
      name: 'Kalisto',
      description:
        'Kalisto adalah bulan terbesar kedua Yupiter. Permukaannya merupakan salah satu bentang alam paling purba dan paling penuh kawah di Tata Surya.',
    },
    Saturn: {
      name: 'Saturnus',
      description:
        'Saturnus adalah planet keenam dari Matahari dan terbesar kedua di Tata Surya. Sangat terkenal karena sistem cincin spektakuler yang membentang ribuan kilometer namun hanya setebal beberapa puluh meter.',
    },
    Mimas: {
      name: 'Mimas',
      description:
        'Mimas adalah bulan Saturnus yang terkenal dengan kawah tabrakan raksasa Herschel, membuatnya menyerupai stasiun luar angkasa "Death Star".',
    },
    Enceladus: {
      name: 'Enseladus',
      description:
        'Enseladus adalah bulan es Saturnus yang memantulkan hampir 100% sinar matahari. Di kutub selatannya terdapat geiser kriovulkanik aktif yang menyemburkan uap air dan senyawa organik ke ruang angkasa.',
    },
    Titan: {
      name: 'Titan',
      description:
        'Titan adalah bulan terbesar Saturnus dan terbesar kedua di Tata Surya. Merupakan satu-satunya bulan dengan atmosfer tebal dan cairan stabil berupa danau hidrokarbon di permukaannya.',
    },
    Iapetus: {
      name: 'Iapetus',
      description:
        'Iapetus adalah bulan Saturnus yang unik dengan kontras dua warna dramatis: satu belahan gelap pekat bagai batu bara dan belahan lainnya terang cemerlang bagai salju.',
    },
    Uranus: {
      name: 'Uranus',
      description:
        'Uranus adalah planet ketujuh dari Matahari. Raksasa es ini memiliki keunikan poros rotasi yang miring ekstrem sebesar 97,77 derajat, berotasi seolah menggelinding di bidang orbitnya.',
    },
    Neptune: {
      name: 'Neptunus',
      description:
        'Neptunus adalah planet kedelapan dan terjauh di Tata Surya. Raksasa es berwarna biru pekat ini memiliki angin terkuat di Tata Surya dengan kecepatan melampaui 2.100 km/jam.',
    },
    Triton: {
      name: 'Triton',
      description:
        'Triton adalah satelit terbesar Neptunus dan satu-satunya bulan besar di Tata Surya yang mengorbit secara retrograd (berlawanan arah dengan rotasi planet induknya).',
    },
    Pluto: {
      name: 'Pluto',
      description:
        'Pluto adalah planet kerdil di Sabuk Kuiper. Merupakan objek pertama dan terbesar yang ditemukan di wilayah Sabuk Kuiper di luar orbit Neptunus.',
    },
    Charon: {
      name: 'Karon',
      description:
        'Karon adalah satelit terbesar dari lima satelit alami Pluto. Ukurannya yang besar relatif terhadap Pluto membuat keduanya sering dianggap sebagai sistem planet kerdil biner.',
    },
    Ceres: {
      name: 'Ceres',
      description:
        'Ceres adalah objek terbesar di sabuk asteroid antara Mars dan Yupiter, serta satu-satunya planet kerdil yang berada di Tata Surya bagian dalam.',
    },
    Eris: {
      name: 'Eris',
      description:
        'Eris adalah salah satu planet kerdil paling masif di Tata Surya, terletak di piringan tersebar di luar Sabuk Kuiper.',
    },
    Haumea: {
      name: 'Haumea',
      description:
        'Haumea adalah planet kerdil berbentuk elipsoid memanjang akibat rotasinya yang luar biasa cepat, menyelesaikan satu putaran dalam waktu kurang dari 4 jam.',
    },
    Makemake: {
      name: 'Makemake',
      description:
        'Makemake adalah planet kerdil di Sabuk Kuiper dengan permukaan sangat dingin yang dilapisi metana dan etana beku.',
    },
  },
  spacecraft: {
    'Apollo 11': {
      name: 'Apollo 11',
      description:
        'Misi luar angkasa Amerika Serikat yang pertama kali mendaratkan manusia di Bulan pada 20 Juli 1969, dipimpin oleh Neil Armstrong dan Buzz Aldrin.',
    },
    'Sputnik 1': {
      name: 'Sputnik 1',
      description:
        'Satelit buatan pertama di dunia yang diluncurkan oleh Uni Soviet pada 4 Oktober 1957, menandai dimulainya Era Antariksa manusia.',
    },
    ISS: {
      name: 'Stasiun Luar Angkasa Internasional (ISS)',
      description:
        'Laboratorium penelitian modular terbesar di orbit rendah Bumi, hasil kolaborasi multinasional antara NASA, Roscosmos, JAXA, ESA, dan CSA.',
    },
    'ISS (International Space Station)': {
      name: 'Stasiun Luar Angkasa Internasional (ISS)',
      description:
        'Laboratorium penelitian modular terbesar di orbit rendah Bumi, hasil kolaborasi multinasional antara NASA, Roscosmos, JAXA, ESA, dan CSA.',
    },
    'Hubble Space Telescope': {
      name: 'Teleskop Luar Angkasa Hubble',
      description:
        'Teleskop luar angkasa legendaris yang diluncurkan pada tahun 1990 dan terus beroperasi, merevolusi pemahaman astronomi modern tentang alam semesta.',
    },
    'Voyager 1': {
      name: 'Voyager 1',
      description:
        'Wahana penjelajah antariksa NASA yang diluncurkan pada 1977. Merupakan objek buatan manusia terjauh dari Bumi yang kini menjelajahi ruang antarbintang.',
    },
    JWST: {
      name: 'Teleskop Luar Angkasa James Webb (JWST)',
      description:
        'Teleskop astronomi inframerah paling canggih yang mengorbit titik Lagrange L2 Matahari-Bumi, mampu mengamati galaksi-galaksi terawal di alam semesta.',
    },
    'James Webb Space Telescope': {
      name: 'Teleskop Luar Angkasa James Webb (JWST)',
      description:
        'Teleskop astronomi inframerah paling canggih yang mengorbit titik Lagrange L2 Matahari-Bumi, mampu mengamati galaksi-galaksi terawal di alam semesta.',
    },
    'Cassini-Huygens': {
      name: 'Cassini-Huygens',
      description:
        'Misi wahana antariksa eksplorasi sistem Saturnus yang mempelajari cincin, atmosfer, dan bulan-bulan Saturnus secara mendalam antara 2004 dan 2017.',
    },
    Cassini: {
      name: 'Cassini-Huygens',
      description:
        'Misi wahana antariksa eksplorasi sistem Saturnus yang mempelajari cincin, atmosfer, dan bulan-bulan Saturnus secara mendalam antara 2004 dan 2017.',
    },
    'Voyager 2': {
      name: 'Voyager 2',
      description:
        'Satu-satunya wahana antariksa yang pernah mengunjungi kedua raksasa es Tata Surya: Uranus dan Neptunus.',
    },
  },
  comets: {
    "Halley's Comet": {
      name: 'Komet Halley',
      description:
        'Komet periodik paling terkenal yang kembali mendekati Bumi setiap 75–76 tahun, telah tercatat dalam sejarah pengamatan astronomi selama lebih dari dua milenium.',
    },
    'Comet Hale-Bopp': {
      name: 'Komet Hale-Bopp',
      description:
        'Salah satu komet paling terang dan paling banyak diamati pada abad ke-20, dapat terlihat dengan mata telanjang selama rekor 18 bulan berturut-turut.',
    },
    'Hale-Bopp': {
      name: 'Komet Hale-Bopp',
      description:
        'Salah satu komet paling terang dan paling banyak diamati pada abad ke-20, dapat terlihat dengan mata telanjang selama rekor 18 bulan berturut-turut.',
    },
  },
}
