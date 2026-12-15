import type { TranslationSchema } from '../../types'

export const bsSolarSystem: Pick<TranslationSchema, 'bodies' | 'spacecraft' | 'comets'> = {
  bodies: {
    Sun: {
      name: 'Sunce',
      description:
        'Sunce je zvijezda u centru našeg Sunčevog sistema. To je skoro savršena kugla vruće plazme, zagrijana do usijanja nuklearnom fuzijom u svom jezgru, odakle zrači energiju neophodnu za život na Zemlji.',
    },
    Mercury: {
      name: 'Merkur',
      description:
        'Merkur je najmanja planeta u Sunčevom sistemu i najbliža Suncu. Njegova orbita oko Sunca traje samo 87,97 zemaljskih dana, što je najbrže među svim planetama.',
    },
    Venus: {
      name: 'Venera',
      description:
        'Venera je druga planeta od Sunca. Posjeduje najgušću atmosferu među terestričkim planetama, sa preko 96% ugljik-dioksida, stvarajući ekstremni efekat staklenika i površinsku temperaturu od oko 465°C.',
    },
    Earth: {
      name: 'Zemlja',
      description:
        'Zemlja je treća planeta od Sunca i jedini poznati astronomski objekat na kojem postoji život. Oko 71% njene površine pokriveno je vodom, a zaštićena je snažnim magnetnim poljem.',
    },
    Moon: {
      name: 'Mjesec',
      description:
        'Mjesec je jedini prirodni satelit Zemlje. Peti je po veličini prirodni satelit u Sunčevom sistemu i najveći u odnosu na planetu oko koje kruži.',
    },
    Mars: {
      name: 'Mars',
      description:
        'Mars je četvrta planeta od Sunca i druga najmanja u Sunčevom sistemu. Poznat kao "Crvena planeta" zbog željeznog oksida na površini, dom je najvećeg vulkana (Olympus Mons) i najdubljeg kanjona u Sunčevom sistemu.',
    },
    Phobos: {
      name: 'Fobos',
      description:
        'Fobos je unutrašnji i veći od dva prirodna satelita Marsa. Nepravilnog je oblika i kruži izuzetno blizu Marsove površine.',
    },
    Deimos: {
      name: 'Dejmos',
      description:
        'Dejmos je manji i vanjski Marsov satelit. Prekriven je debelim slojem regolita koji ublažava izgled njegovih kratera.',
    },
    Jupiter: {
      name: 'Jupiter',
      description:
        'Jupiter je peta planeta od Sunca i najveća u Sunčevom sistemu. Ovaj gasoviti div ima masu preko dva i po puta veću od svih ostalih planeta zajedno, uz čuvenu Veliku crvenu pjegu.',
    },
    Io: {
      name: 'Ija',
      description:
        'Ija je unutrašnji od četiri galilejska mjeseca Jupitera. Sa više od 400 aktivnih vulkana, to je geološki najaktivniji objekat u čitavom Sunčevom sistemu.',
    },
    Europa: {
      name: 'Evropa',
      description:
        'Evropa je najmanji galilejski mjesec koji kruži oko Jupitera. Ispod glatke ledene kore krije se duboki okean tečne vode koji bi mogao pružati uslove za život.',
    },
    Ganymede: {
      name: 'Ganimed',
      description:
        'Ganimed je najveći i najmasivniji mjesec u Sunčevom sistemu, veći čak i od planete Merkur. Jedini je poznati mjesec koji posjeduje sopstveno magnetno polje.',
    },
    Callisto: {
      name: 'Kalisto',
      description:
        'Kalisto je drugi po veličini Jupiterov mjesec. Njegova drevna površina je među najviše izbrazdanim kraterima u čitavom Sunčevom sistemu.',
    },
    Saturn: {
      name: 'Saturn',
      description:
        'Saturn je šesta planeta od Sunca i druga po veličini u Sunčevom sistemu. Najpoznatiji je po svom veličanstvenom i složenom sistemu prstenova sačinjenih od leda i stijena.',
    },
    Mimas: {
      name: 'Mimas',
      description:
        'Mimas je Saturnov mjesec poznat po gigantskom udarnom krateru Heršel, zbog čega nevjerovatno podsjeća na "Zvijezdu smrti".',
    },
    Enceladus: {
      name: 'Encelad',
      description:
        'Encelad je sjajni ledeni mjesec Saturna koji reflektuje skoro 100% Sunčeve svjetlosti. Gejziri na njegovom južnom polu izbacuju vodenu paru i organske molekule u svemir.',
    },
    Titan: {
      name: 'Titan',
      description:
        'Titan je najveći Saturnov mjesec i drugi po veličini u Sunčevom sistemu. Jedini je satelit sa gustom atmosferom i stabilnim tečnim jezerima ugljovodonika na površini.',
    },
    Iapetus: {
      name: 'Japet',
      description:
        'Japet je Saturnov mjesec karakterističan po svom dvobojnom izgledu: jedna polulopta mu je tamna poput uglja, a druga svijetla poput snijega.',
    },
    Uranus: {
      name: 'Uran',
      description:
        'Uran je sedma planeta od Sunca. Ovaj ledeni div ima nagib ose rotacije od čak 97,77 stepeni, pa se praktično "kotrlja" po svojoj orbitalnoj ravni.',
    },
    Neptune: {
      name: 'Neptun',
      description:
        'Neptun je osma i najudaljenija planeta Sunčevog sistema. Poznat je po dubokoj plavoj boji i najbržim vjetrovima u Sunčevom sistemu koji dostižu preko 2.100 km/h.',
    },
    Triton: {
      name: 'Triton',
      description:
        'Triton je najveći Neptunov satelit i jedini veliki mjesec u Sunčevom sistemu koji se kreće u retrogradnoj orbiti (suprotno od rotacije matične planete).',
    },
    Pluto: {
      name: 'Pluton',
      description:
        'Pluton je patuljasta planeta u Kojperovom pojasu iza orbite Neptuna. Bio je prvi i najveći otkriveni objekat u ovom dalekom ledenom pojasu.',
    },
    Charon: {
      name: 'Haron',
      description:
        'Haron je najveći od pet prirodnih satelita Plutona. Zbog srazmjerne veličine, Pluton i Haron čine jedinstven binarni sistem patuljastih planeta.',
    },
    Ceres: {
      name: 'Cerera',
      description:
        'Cerera je najveći objekat u glavnom asteroidnom pojasu između Marsa i Jupitera i jedina patuljasta planeta u unutrašnjem dijelu Sunčevog sistema.',
    },
    Eris: {
      name: 'Erida',
      description:
        'Erida je masivna patuljasta planeta smještena u rasejanom disku izvan Kojperovog pojasa, čije je otkriće dovelo do redefinisanja pojma planete.',
    },
    Haumea: {
      name: 'Haumea',
      description:
        'Haumea je patuljasta planeta elipsoidnog oblika uzrokovanog izuzetno brzom rotacijom (jedan dan traje manje od 4 sata).',
    },
    Makemake: {
      name: 'Makemake',
      description:
        'Makemake je patuljasta planeta u Kojperovom pojasu prekrivena zaleđenim metanom i etanom, sa izrazito niskim temperaturama.',
    },
  },
  spacecraft: {
    'Apollo 11': {
      name: 'Apolo 11',
      description:
        'Američka svemirska misija koja je 20. jula 1969. prvi put spustila ljude na Mjesec, pod komandom Nila Armstronga i Baza Oldrina.',
    },
    'Sputnik 1': {
      name: 'Sputnjik 1',
      description:
        'Prvi vještački Zemljin satelit, lansiran od strane Sovjetskog Saveza 4. oktobra 1957. godine, čime je započela svemirska era čovječanstva.',
    },
    ISS: {
      name: 'Međunarodna svemirska stanica (ISS)',
      description:
        'Najveća modularna laboratorija u niskoj Zemljinoj orbiti, plod saradnje svemirskih agencija NASA, Roskosmos, JAXA, ESA i CSA.',
    },
    'ISS (International Space Station)': {
      name: 'Međunarodna svemirska stanica (ISS)',
      description:
        'Najveća modularna laboratorija u niskoj Zemljinoj orbiti, plod saradnje svemirskih agencija NASA, Roskosmos, JAXA, ESA i CSA.',
    },
    'Hubble Space Telescope': {
      name: 'Svemirski teleskop Habl',
      description:
        'Revolucionarni svemirski teleskop lansiran 1990. godine koji je iz temelja promijenio naše razumijevanje kosmosa i astrofizike.',
    },
    'Voyager 1': {
      name: 'Vojadžer 1',
      description:
        'Sonda koju je NASA lansirala 1977. godine. Najudaljeniji je objekat stvoren ljudskom rukom, a danas krstari međuzvjezdanim prostorom.',
    },
    JWST: {
      name: 'Svemirski teleskop Džejms Veb (JWST)',
      description:
        'Najsavremeniji infracrveni svemirski teleskop koji posmatra prve galaksije nastale nakon Velikog praska iz tačke Lagranž L2.',
    },
    'James Webb Space Telescope': {
      name: 'Svemirski teleskop Džejms Veb (JWST)',
      description:
        'Najsavremeniji infracrveni svemirski teleskop koji posmatra prve galaksije nastale nakon Velikog praska iz tačke Lagranž L2.',
    },
    'Cassini-Huygens': {
      name: 'Kasini-Hojgens',
      description:
        'Vodeća svemirska misija koja je od 2004. do 2017. detaljno istraživala Saturn, njegove veličanstvene prstenove i neobične mjesece.',
    },
    Cassini: {
      name: 'Kasini-Hojgens',
      description:
        'Vodeća svemirska misija koja je od 2004. do 2017. detaljno istraživala Saturn, njegove veličanstvene prstenove i neobične mjesece.',
    },
    'Voyager 2': {
      name: 'Vojadžer 2',
      description:
        'Jedina svemirska letjelica u historiji koja je izbliza posjetila oba ledena diva: Uran i Neptun.',
    },
  },
  comets: {
    "Halley's Comet": {
      name: 'Halejeva kometa',
      description:
        'Najpoznatija periodična kometa koja se vraća u blizinu Zemlje svakih 75–76 godina, a astronomi je posmatraju već duže od dva milenija.',
    },
    'Comet Hale-Bopp': {
      name: 'Kometa Hejl-Bop',
      description:
        'Jedna od najsjajnijih i najduže posmatranih kometa 20. vijeka, ostala je vidljiva golim okom tokom rekordnih 18 mjeseci.',
    },
    'Hale-Bopp': {
      name: 'Kometa Hejl-Bop',
      description:
        'Jedna od najsjajnijih i najduže posmatranih kometa 20. vijeka, ostala je vidljiva golim okom tokom rekordnih 18 mjeseci.',
    },
  },
}
