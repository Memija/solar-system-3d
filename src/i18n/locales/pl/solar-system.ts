import type { TranslationSchema } from '../../types'

export const plSolarSystem: Pick<TranslationSchema, 'bodies' | 'spacecraft' | 'comets'> = {
  bodies: {
    Sun: {
      name: 'Słońce',
      description:
        'Słońce to gwiazda centralna Układu Słonecznego. Jest niemal idealną kulą gorącej plazmy, rozgrzaną do białości przez reakcje fuzji jądrowej wodoru w hel zachodzące w jej jądrze, emitującą życiodajne światło i ciepło.',
    },
    Mercury: {
      name: 'Merkury',
      description:
        'Merkury to najmniejsza i znajdująca się najbliżej Słońca planeta Układu Słonecznego. Jej obieg wokół Słońca trwa zaledwie 87,97 ziemskich dni – najkrócej ze wszystkich planet.',
    },
    Venus: {
      name: 'Wenus',
      description:
        'Wenus to druga planeta od Słońca. Posiada najgęstszą atmosferę spośród planet skalistych, składającą się w ponad 96% z dwutlenku węgla, co wywołuje skrajny efekt cieplarniany z temperaturą powierzchni sięgającą 465°C.',
    },
    Earth: {
      name: 'Ziemia',
      description:
        'Ziemia to trzecia planeta od Słońca i jedyny znany obiekt we wszechświecie, na którym rozwinęło się życie. Około 71% jej powierzchni pokrywa woda, a przed wiatrem słonecznym chroni ją silne pole magnetyczne.',
    },
    Moon: {
      name: 'Księżyc',
      description:
        'Księżyc to jedyny naturalny satelita Ziemi. Jest piątym co do wielkości księżycem w Układzie Słonecznym i największym w stosunku do rozmiarów planety, wokół której krąży.',
    },
    Mars: {
      name: 'Mars',
      description:
        'Mars to czwarta planeta od Słońca. Nazywany "Czerwoną Planetą" z powodu tlenków żelaza pokrywających jego powierzchnię, jest domem dla najwyższego wulkanu (Olympus Mons) i najgłębszych kanionów w Układzie Słonecznym.',
    },
    Phobos: {
      name: 'Fobos',
      description:
        'Fobos to wewnętrzny i większy z dwóch naturalnych satelitów Marsa. Ma nieregularny kształt i krąży na skrajnie niskiej wysokości nad powierzchnią planety.',
    },
    Deimos: {
      name: 'Deimos',
      description:
        'Deimos to mniejszy i zewnętrzny księżyc Marsa, pokryty grubą warstwą regolitu wygładzającą jego kratery uderzeniowe.',
    },
    Jupiter: {
      name: 'Jowisz',
      description:
        'Jowisz to piąta planeta od Słońca i największa w Układzie Słonecznym. Ten gazowy olbrzym ma masę ponad dwa i pół razy większą niż wszystkie pozostałe planety razem wzięte oraz słynną Wielką Czerwoną Plamę.',
    },
    Io: {
      name: 'Io',
      description:
        'Io to najbardziej wewnętrzny z czterech galileuszowych księżyców Jowisza. Z ponad 400 czynnymi wulkanami jest najbardziej aktywnym geologicznie ciałem w całym Układzie Słonecznym.',
    },
    Europa: {
      name: 'Europa',
      description:
        'Europa to najmniejszy z księżyców galileuszowych Jowisza. Pod jej gładką lodową skorupą kryje się ocean ciekłej wody, który może stwarzać warunki do istnienia pozaziemskiego życia.',
    },
    Ganymede: {
      name: 'Ganimedes',
      description:
        'Ganimedes to największy i najbardziej masywny księżyc w Układzie Słonecznym, przewyższający rozmiarami planetę Merkury. Jako jedyny znany księżyc generuje własne pole magnetyczne.',
    },
    Callisto: {
      name: 'Kallisto',
      description:
        'Kallisto to drugi co do wielkości księżyc Jowisza. Jego pradawna powierzchnia należy do najbardziej pokrytych kraterami obiektów w Układzie Słonecznym.',
    },
    Saturn: {
      name: 'Saturn',
      description:
        'Saturn to szósta planeta od Słońca i druga pod względem wielkości. Zasłynął ze swojego spektakularnego i skomplikowanego systemu pierścieni złożonych z cząstek lodu i skał.',
    },
    Mimas: {
      name: 'Mimas',
      description:
        'Mimas to księżyc Saturna znany z ogromnego krateru uderzeniowego Herschel, przez który do złudzenia przypomina "Gwiazdę Śmierci".',
    },
    Enceladus: {
      name: 'Enceladus',
      description:
        'Enceladus to lodowy księżyc Saturna odbijający niemal 100% światła słonecznego. Na jego biegunie południowym gejzery wyrzucają w przestrzeń kosmiczną pióropusze pary wodnej i cząstek organicznych.',
    },
    Titan: {
      name: 'Tytan',
      description:
        'Tytan to największy księżyc Saturna i drugi w Układzie Słonecznym. Jest jedynym znanym księżycem z gęstą atmosferą i stabilnymi powierzchniowymi jeziorami ciekłych węglowodorów.',
    },
    Iapetus: {
      name: 'Japet',
      description:
        'Japet to księżyc Saturna wyróżniający się niezwykłym, dwubarwnym ubarwieniem: jedna z jego półkul jest ciemna jak węgiel, a druga jasna jak śnieg.',
    },
    Uranus: {
      name: 'Uran',
      description:
        'Uran to siódma planeta od Słońca. Oś obrotu tego lodowego olbrzyma jest nachylona pod kątem aż 97,77 stopnia, przez co planeta zdaje się toczyć po swojej orbicie.',
    },
    Neptune: {
      name: 'Neptun',
      description:
        'Neptun to ósma i najdalsza planeta Układu Słonecznego. Błękitny lodowy olbrzym słynie z najpotężniejszych wiatrów w Układzie Słonecznym, przekraczających 2100 km/h.',
    },
    Triton: {
      name: 'Tryton',
      description:
        'Tryton to największy księżyc Neptuna i jedyny wielki księżyc w Układzie Słonecznym poruszający się po orbicie wstecznej, przeciwnie do kierunku obrotu planety.',
    },
    Pluto: {
      name: 'Pluton',
      description:
        'Pluton to planeta karłowata w Pasie Kuipera za orbitą Neptuna. Był pierwszym i największym odkrytym obiektem w tym odległym lodowym pierścieniu.',
    },
    Charon: {
      name: 'Charon',
      description:
        'Charon to największy z pięciu księżyców Plutona. Ze względu na porównywalną masę, Pluton i Charon tworzą unikalny układ podwójny planet karłowatych.',
    },
    Ceres: {
      name: 'Ceres',
      description:
        'Ceres to największy obiekt w pasie planetoid między Marsem a Jowiszem i jedyna planeta karłowata położona w wewnętrznym Układzie Słonecznym.',
    },
    Eris: {
      name: 'Eris',
      description:
        'Eris to masywna planeta karłowata znajdująca się w dysku rozproszonym za Pasem Kuipera, której odkrycie zapoczątkowało nową definicję planety.',
    },
    Haumea: {
      name: 'Haumea',
      description:
        'Haumea to planeta karłowata o wydłużonym, elipsoidalnym kształcie wywołanym niezwykle szybkim obrotem wokół własnej osi (doba trwa poniżej 4 godzin).',
    },
    Makemake: {
      name: 'Makemake',
      description:
        'Makemake to lodowata planeta karłowata w Pasie Kuipera, pokryta zamarzniętym metanem i etanem.',
    },
  },
  spacecraft: {
    'Apollo 11': {
      name: 'Apollo 11',
      description:
        'Amerykańska misja kosmiczna, podczas której Neil Armstrong i Buzz Aldrin 20 lipca 1969 roku jako pierwsi ludzie w historii postawili stopę na Księżycu.',
    },
    'Sputnik 1': {
      name: 'Sputnik 1',
      description:
        'Pierwszy w historii sztuczny satelita Ziemi, wystrzelony przez Związek Radziecki 4 października 1957 roku, inaugurujący erę kosmiczną.',
    },
    ISS: {
      name: 'Międzynarodowa Stacja Kosmiczna (ISS)',
      description:
        'Największe orbitalne laboratorium badawcze na niskiej orbicie okołoziemskiej, wspólne dzieło agencji NASA, Roskosmos, JAXA, ESA i CSA.',
    },
    'ISS (International Space Station)': {
      name: 'Międzynarodowa Stacja Kosmiczna (ISS)',
      description:
        'Największe orbitalne laboratorium badawcze na niskiej orbicie okołoziemskiej, wspólne dzieło agencji NASA, Roskosmos, JAXA, ESA i CSA.',
    },
    'Hubble Space Telescope': {
      name: 'Kosmiczny Teleskop Hubble’a',
      description:
        'Legendarny teleskop kosmiczny wyniesiony na orbitę w 1990 roku, który zrewolucjonizował naszą wiedzę o wszechświecie i astrofizyce.',
    },
    'Voyager 1': {
      name: 'Voyager 1',
      description:
        'Sonda kosmiczna wystrzelona przez NASA w 1977 roku. Jest najodleglejszym od Ziemi obiektem stworzonym przez człowieka, przemierzającym przestrzeń międzygwiezdną.',
    },
    JWST: {
      name: 'Kosmiczny Teleskop Jamesa Webba (JWST)',
      description:
        'Najpotężniejszy teleskop kosmiczny obserwujący wszechświat w podczerwieni z punktu Lagrange’a L2, rejestrujący światło pierwszych galaktyk.',
    },
    'James Webb Space Telescope': {
      name: 'Kosmiczny Teleskop Jamesa Webba (JWST)',
      description:
        'Najpotężniejszy teleskop kosmiczny obserwujący wszechświat w podczerwieni z punktu Lagrange’a L2, rejestrujący światło pierwszych galaktyk.',
    },
    'Cassini-Huygens': {
      name: 'Cassini-Huygens',
      description:
        'Przełomowa misja kosmiczna badająca układ Saturna, jego pierścienie i niezwykłe księżyce w latach 2004–2017.',
    },
    Cassini: {
      name: 'Cassini-Huygens',
      description:
        'Przełomowa misja kosmiczna badająca układ Saturna, jego pierścienie i niezwykłe księżyce w latach 2004–2017.',
    },
    'Voyager 2': {
      name: 'Voyager 2',
      description:
        'Jedyna sonda kosmiczna w dziejach ludzkości, która dotarła w pobliże obydwu lodowych olbrzymów: Urana i Neptuna.',
    },
  },
  comets: {
    "Halley's Comet": {
      name: 'Kometa Halleya',
      description:
        'Najsłynniejsza kometa okresowa, powracająca w okolice Ziemi co 75–76 lat, obserwowana przez astronomów od ponad dwóch tysiącleci.',
    },
    'Comet Hale-Bopp': {
      name: 'Kometa Hale’a-Boppa',
      description:
        'Jedna z najjaśniejszych i najdłużej obserwowanych komet XX wieku, widoczna gołym okiem przez rekordowe 18 miesięcy.',
    },
    'Hale-Bopp': {
      name: 'Kometa Hale’a-Boppa',
      description:
        'Jedna z najjaśniejszych i najdłużej obserwowanych komet XX wieku, widoczna gołym okiem przez rekordowe 18 miesięcy.',
    },
  },
}
