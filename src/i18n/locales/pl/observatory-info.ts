import type { TranslationSchema } from '../../types'

export const plObservatoryInfo: Pick<
  TranslationSchema,
  'settingSummaries' | 'ephemerisTime' | 'telemetryMetrics'
> = {
  settingSummaries: {
    celestialNav:
      'Namierzaj, śledź i ustawiaj kamerę na planety, księżyce i sondy z efemerydami JPL.',
    pauseResume:
      'Zatrzymuje upływ czasu w całym Układzie Słonecznym, umożliwiając badanie koniunkcji planet.',
    speedPresets: 'Skalibrowane prędkości czasu od rzeczywistego 1:1 do 1 miesiąca na sekundę.',
    timeSpeed: 'Płynna regulacja prędkości symulacji w precyzyjnych krokach co 0,005 dnia/s.',
    jumpToDate: 'Oblicza autentyczne pozycje planet dla dowolnej daty historycznej lub przyszłej.',
    ephemeris:
      'Tabela referencyjna obliczonych współrzędnych niebieskich służąca do wyznaczania dokładnych pozycji Słońca, Księżyca, planet, komet i sond w dowolnej dacie historycznej lub przyszłej.',
    showOrbits:
      'Włącza eliptyczne trajektorie orbit keplerowskich dla wszystkich ciał niebieskich.',
    showMoons: 'Wyświetla modele 3D i orbity naturalnych satelitów krążących wokół planet.',
    showConstellations:
      'Wyświetla klasyczne gwiazdozbiory i linie asteryzmów na sferze niebieskiej.',
    showAsteroids: 'Renderuje główny pas planetoid między Marsem a Jowiszem z przerwami Kirkwooda.',
    showKuiperBelt:
      'Wizualizuje zewnętrzny dysk lodowych ciał, planet karłowatych i komet za orbitą Neptuna.',
    showDwarfPlanets: 'Włącza planety karłowate, w tym Ceres, Plutona, Eris, Haumeę i Makemake.',
    showComets: 'Renderuje komety okresowe z dynamicznymi warkoczami jonowymi i pyłowymi.',
    showSpacecraft:
      'Wizualizuje trajektorie słynnych sond, m.in. Voyager 1, Cassini i New Horizons.',
    showMeteors: 'Renderuje roje meteorów spalające się w górnych warstwach atmosfery Ziemi.',
    showTrails:
      'Rysuje dynamiczne ślady prędkości za ciałami ilustrujące różnice prędkości orbitalnych.',
    orbitFocus:
      'Blokuje śledzenie kamery na wybranym obiekcie z pełną swobodą obrotu i przybliżania.',
    surfaceView: 'Umieszcza obserwatora na powierzchni wybranego świata z widokiem na horyzont.',
    freeCamera:
      'Odłącza kamerę, dając pełną swobodę sześciu stopni ruchu w przestrzeni kosmicznej.',
    cinematicTour: 'Automatyczna filmowa podróż po najważniejszych obiektach Układu Słonecznego.',
    tourSpeed:
      'Reguluje czas przebywania kamery na orbicie każdego ciała podczas automatycznej podróży.',
    realisticDistances:
      'Przełącza między skróconą skalą poglądową a autentyczną skalą fizyczną 1:1.',
    showHabitableZone:
      'Wizualizuje ekosferę wokół Słońca, w której może istnieć woda w stanie ciekłym.',
    showEclipticGrid:
      'Wyświetla siatkę płaszczyzny orbity Ziemi wokół Słońca jako układ odniesienia.',
    enableBloom: 'Włącza poświatę atmosferyczną, blask korony słonecznej i efekt świetlny HDR.',
    realisticLighting:
      'Symuluje realistyczny spadek natężenia światła słonecznego i głębokie cienie kosmiczne.',
    showAxes:
      'Wyświetla przestrzenne osie współrzędnych (X: czerwona, Y: zielona, Z: niebieska) w centrum Słońca.',
    minimap: 'Włącza taktyczny ekran radaru w prawym dolnym rogu śledzący pobliskie obiekty.',
    telemetry:
      'Wyświetla wskaźniki wydajności graficznej w czasie rzeczywistym, w tym FPS (klatki na sekundę), czas klatki i pamięć GPU (procesora graficznego).',
    measureMode:
      'Mierzy odległości astronomiczne w czasie rzeczywistym (w j.a. i mln km) między dwoma wybranymi ciałami niebieskimi.',
    audio:
      'Proceduralne tło dźwiękowe głębokiego kosmosu i sygnały interfejsu. Sam kosmos jest cichy; to artystyczna sonifikacja.',
    fullscreen: 'Rozszerza obserwatorium na cały ekran.',
    snapshot: 'Zapisuje bieżący widok jako plik graficzny.',
    shortcuts: 'Wyświetla wszystkie skróty klawiszowe dostępne w obserwatorium.',
  },
  ephemerisTime: {
    jdBadge: 'JD',
    jdTitle: 'Data Juliańska (JD)',
    jdDesc:
      'Ciągła liczba dni, które upłynęły od południa UTC 1 stycznia 4713 r. p.n.e., pozwalająca astronomom obliczać dokładne odstępy czasu przez tysiąclecia bez nieregularności kalendarza i lat przestępnych.',
    j2000Badge: 'J2000',
    j2000Title: 'Przesunięcie epoki J2000.0',
    j2000Desc:
      'Dokładna liczba dni przed (-) lub po (+) 1 stycznia 2000 r. o 12:00 UTC (JD 2451545,0) — standardowym punkcie odniesienia NASA JPL służącym do obliczania wszystkich orbit planetarnych.',
  },
  telemetryMetrics: {
    fps: {
      title: 'Klatki na sekundę',
      desc: 'Liczba obrazów 3D na sekundę (≥50 płynnie, 30–49 średnio, <30 duże obciążenie).',
    },
    ms: {
      title: 'Czas klatki',
      desc: 'Czas w milisekundach potrzebny na wyrenderowanie jednej klatki (16,6 ms = 60 FPS).',
    },
    calls: {
      title: 'Wywołania rysowania',
      desc: 'Liczba poleceń renderowania WebGL wysyłanych do karty graficznej na klatkę.',
    },
    tris: {
      title: 'Trójkąty 3D',
      desc: 'Łączna liczba trójkątów siatki 3D tworzących planety, księżyce i sondy.',
    },
    tex: {
      title: 'Tekstury 3D',
      desc: 'Aktywne tekstury powierzchni, chmur i pierścieni w pamięci karty graficznej.',
    },
    mem: {
      title: 'Pamięć podręczna',
      desc: 'Bieżące zużycie pamięci przeglądarki przez dane symulacji i trajektorii.',
    },
  },
}
