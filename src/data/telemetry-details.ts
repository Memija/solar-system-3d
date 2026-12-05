import { i18n } from '../i18n'
import type { SupportedLanguage } from '../i18n/types'
import type {
  EphemerisTimeDetails,
  TelemetryMetricDetailItem,
  TelemetryMetricDetails,
  TelemetryMetricKey,
} from '../types'

export type {
  EphemerisTimeDetails,
  TelemetryMetricDetailItem,
  TelemetryMetricDetails,
  TelemetryMetricKey,
}

export const EPHEMERIS_TIME_DETAILS: Record<SupportedLanguage, EphemerisTimeDetails> = {
  en: {
    jdBadge: 'JD',
    jdTitle: 'Julian Date (JD)',
    jdDesc:
      'A continuous count of days elapsed since noon UTC on January 1, 4713 BC, allowing astronomers to compute exact time intervals across millennia without calendar or leap-year irregularities.',
    j2000Badge: 'J2000',
    j2000Title: 'J2000.0 Epoch Offset',
    j2000Desc:
      'The exact number of days before (-) or after (+) January 1, 2000 at 12:00 UTC (JD 2451545.0) — the standard NASA JPL reference baseline used to propagate all planetary orbits.',
  },
  bs: {
    jdBadge: 'JD',
    jdTitle: 'Julijanski datum (JD)',
    jdDesc:
      'Neprekidni broj dana proteklih od podneva (UTC) 1. januara 4713. p.n.e., što astronomima omogućava tačan izračun vremenskih razmaka kroz milenije bez kalendarskih nepravilnosti i prestupnih godina.',
    j2000Badge: 'J2000',
    j2000Title: 'Pomak od epohe J2000.0',
    j2000Desc:
      'Tačan broj dana prije (-) ili poslije (+) 1. januara 2000. u 12:00 UTC (JD 2451545.0) — standardne NASA JPL referentne tačke iz koje se izračunavaju sve orbitalne putanje.',
  },
  sr: {
    jdBadge: 'ЈД',
    jdTitle: 'Јулијански датум (ЈД)',
    jdDesc:
      'Непрекидни број дана протеклих од поднева (UTC) 1. јануара 4713. п.н.е., што астрономима омогућава тачан прорачун временских интервала кроз миленијуме без календарских неправилности и преступних година.',
    j2000Badge: 'J2000',
    j2000Title: 'Помак од епохе J2000.0',
    j2000Desc:
      'Тачан број дана пре (-) или после (+) 1. јануара 2000. у 12:00 UTC (ЈД 2451545.0) — стандардне NASA JPL референтне тачке из које се израчунавају све орбиталне путање.',
  },
  de: {
    jdBadge: 'JD',
    jdTitle: 'Julianisches Datum (JD)',
    jdDesc:
      'Eine fortlaufende Zählung der Tage seit dem 1. Januar 4713 v. Chr. um 12:00 Uhr UTC, mit der Astronomen exakte Zeitspannen über Jahrtausende ohne Schaltjahres- oder Kalenderabweichungen berechnen.',
    j2000Badge: 'J2000',
    j2000Title: 'J2000.0-Epochenabstand',
    j2000Desc:
      'Die genaue Anzahl der Tage vor (-) oder nach (+) dem 1. Januar 2000 um 12:00 Uhr UTC (JD 2451545,0) — der Standard-Referenzepoche der NASA JPL zur Berechnung aller Planetenbahnen.',
  },
  id: {
    jdBadge: 'JD',
    jdTitle: 'Tanggal Julian (JD)',
    jdDesc:
      'Hitungan hari berkelanjutan sejak tengah hari UTC pada 1 Januari 4713 SM, memungkinkan astronom menghitung selang waktu presisi lintas milenium tanpa kerumitan tahun kabisat atau kalender.',
    j2000Badge: 'J2000',
    j2000Title: 'Selisih Epos J2000.0',
    j2000Desc:
      'Jumlah hari presisi sebelum (-) atau sesudah (+) 1 Januari 2000 pukul 12:00 UTC (JD 2451545.0) — titik acuan standar NASA JPL untuk menghitung posisi orbit seluruh benda langit.',
  },
  pl: {
    jdBadge: 'JD',
    jdTitle: 'Data Juliańska (JD)',
    jdDesc:
      'Ciągła liczba dni, które upłynęły od południa UTC 1 stycznia 4713 r. p.n.e., pozwalająca astronomom obliczać dokładne odstępy czasu przez tysiąclecia bez nieregularności kalendarza i lat przestępnych.',
    j2000Badge: 'J2000',
    j2000Title: 'Przesunięcie epoki J2000.0',
    j2000Desc:
      'Dokładna liczba dni przed (-) lub po (+) 1 stycznia 2000 r. o 12:00 UTC (JD 2451545,0) — standardowym punkcie odniesienia NASA JPL służącym do obliczania wszystkich orbit planetarnych.',
  },
}

export function getEphemerisTimeDetails(): EphemerisTimeDetails {
  const currentLang = (i18n.currentLanguage || 'en') as SupportedLanguage
  return EPHEMERIS_TIME_DETAILS[currentLang] || EPHEMERIS_TIME_DETAILS.en
}

export const TELEMETRY_METRIC_DETAILS: Record<SupportedLanguage, TelemetryMetricDetails> = {
  en: {
    fps: {
      key: 'fps',
      badge: 'FPS',
      title: 'Frames Per Second',
      desc: 'Images rendered per second (≥50 smooth, 30–49 moderate, <30 heavy load).',
    },
    ms: {
      key: 'ms',
      badge: 'ms',
      title: 'Frame Time',
      desc: 'Milliseconds needed to compute and draw one frame (16.6 ms equals 60 FPS).',
    },
    calls: {
      key: 'calls',
      badge: 'Calls',
      title: 'Draw Calls',
      desc: 'WebGL render batches sent from the processor to the graphics card each frame.',
    },
    tris: {
      key: 'tris',
      badge: 'Tris',
      title: '3D Triangles',
      desc: 'Total polygon triangles forming planets, moons, rings, and spacecraft.',
    },
    tex: {
      key: 'tex',
      badge: 'Tex',
      title: '3D Textures',
      desc: 'Active surface, cloud, ring, and starfield maps loaded in graphics memory.',
    },
    mem: {
      key: 'mem',
      badge: 'Mem',
      title: 'Memory Usage',
      desc: 'Current browser memory allocated for orbital mechanics and simulation state.',
    },
  },
  bs: {
    fps: {
      key: 'fps',
      badge: 'FPS',
      title: 'Sličica u sekundi',
      desc: 'Broj 3D slika u sekundi (≥50 glatko, 30–49 umjereno, <30 veliko opterećenje).',
    },
    ms: {
      key: 'ms',
      badge: 'ms',
      title: 'Vrijeme sličice',
      desc: 'Vrijeme u milisekundama za iscrtavanje jedne sličice (16,6 ms odgovara 60 FPS).',
    },
    calls: {
      key: 'calls',
      badge: 'Calls',
      title: 'Pozivi iscrtavanja',
      desc: 'Broj WebGL komandi za crtanje koje procesor šalje grafičkoj kartici po sličici.',
    },
    tris: {
      key: 'tris',
      badge: 'Tris',
      title: '3D trouglovi',
      desc: 'Ukupan broj poligonalnih trouglova koji grade planete, mjesece i letjelice.',
    },
    tex: {
      key: 'tex',
      badge: 'Tex',
      title: '3D teksture',
      desc: 'Aktivne mape površina planeta, oblaka i prstenova u grafičkoj memoriji.',
    },
    mem: {
      key: 'mem',
      badge: 'Mem',
      title: 'Radna memorija',
      desc: 'Trenutna potrošnja radne memorije preglednika za fiziku i putanje.',
    },
  },
  sr: {
    fps: {
      key: 'fps',
      badge: 'FPS',
      title: 'Сличица у секунди',
      desc: 'Број 3D слика у секунди (≥50 глатко, 30–49 умерено, <30 велико оптерећење).',
    },
    ms: {
      key: 'ms',
      badge: 'ms',
      title: 'Време сличице',
      desc: 'Време у милисекундама за исцртавање једне сличице (16,6 ms одговара 60 FPS).',
    },
    calls: {
      key: 'calls',
      badge: 'Calls',
      title: 'Позиви исцртавања',
      desc: 'Број WebGL команди за цртање које процесор шаље графичкој картици по сличици.',
    },
    tris: {
      key: 'tris',
      badge: 'Tris',
      title: '3D троуглови',
      desc: 'Укупан број полигоналних троуглова који граде планете, месеце и летелице.',
    },
    tex: {
      key: 'tex',
      badge: 'Tex',
      title: '3D текстуре',
      desc: 'Активне мапе површина планета, облака и прстенова у графичкој меморији.',
    },
    mem: {
      key: 'mem',
      badge: 'Mem',
      title: 'Радна меморија',
      desc: 'Тренутна потрошња радне меморије прегледача за физику и путање.',
    },
  },
  de: {
    fps: {
      key: 'fps',
      badge: 'FPS',
      title: 'Bilder pro Sekunde',
      desc: 'Gerenderte 3D-Bilder pro Sekunde (≥50 flüssig, 30–49 moderat, <30 hohe Last).',
    },
    ms: {
      key: 'ms',
      badge: 'ms',
      title: 'Bildzeit',
      desc: 'Berechnungszeit in Millisekunden für ein einzelnes Bild (16,6 ms = 60 FPS).',
    },
    calls: {
      key: 'calls',
      badge: 'Calls',
      title: 'Zeichenbefehle',
      desc: 'Anzahl der WebGL-Renderbefehle, die pro Bild an die Grafikkarte gesendet werden.',
    },
    tris: {
      key: 'tris',
      badge: 'Tris',
      title: '3D-Dreiecke',
      desc: 'Gesamtzahl der Polygondreiecke für Planeten, Monde, Ringe und Raumsonden.',
    },
    tex: {
      key: 'tex',
      badge: 'Tex',
      title: '3D-Texturen',
      desc: 'Aktive Oberflächen-, Wolken- und Ringtexturen im Grafikspeicher.',
    },
    mem: {
      key: 'mem',
      badge: 'Mem',
      title: 'Arbeitsspeicher',
      desc: 'Aktueller Speicherbedarf des Browsers für Simulationsdaten und Ephemeriden.',
    },
  },
  id: {
    fps: {
      key: 'fps',
      badge: 'FPS',
      title: 'Frame per Detik',
      desc: 'Jumlah gambar 3D per detik (≥50 mulus, 30–49 sedang, <30 beban berat).',
    },
    ms: {
      key: 'ms',
      badge: 'ms',
      title: 'Waktu Frame',
      desc: 'Waktu dalam milidetik untuk merender satu frame (16,6 ms setara 60 FPS).',
    },
    calls: {
      key: 'calls',
      badge: 'Calls',
      title: 'Perintah Gambar',
      desc: 'Jumlah instruksi render WebGL yang dikirim ke kartu grafis setiap frame.',
    },
    tris: {
      key: 'tris',
      badge: 'Tris',
      title: 'Segitiga 3D',
      desc: 'Total poligon segitiga pembentuk geometri planet, bulan, cincin, dan wahana.',
    },
    tex: {
      key: 'tex',
      badge: 'Tex',
      title: 'Tekstur 3D',
      desc: 'Peta permukaan planet, awan, dan cincin yang aktif di memori kartu grafis.',
    },
    mem: {
      key: 'mem',
      badge: 'Mem',
      title: 'Penggunaan Memori',
      desc: 'Pemakaian memori peramban saat ini untuk perhitungan orbit dan simulasi.',
    },
  },
  pl: {
    fps: {
      key: 'fps',
      badge: 'FPS',
      title: 'Klatki na sekundę',
      desc: 'Liczba obrazów 3D na sekundę (≥50 płynnie, 30–49 średnio, <30 duże obciążenie).',
    },
    ms: {
      key: 'ms',
      badge: 'ms',
      title: 'Czas klatki',
      desc: 'Czas w milisekundach potrzebny na wyrenderowanie jednej klatki (16,6 ms = 60 FPS).',
    },
    calls: {
      key: 'calls',
      badge: 'Calls',
      title: 'Wywołania rysowania',
      desc: 'Liczba poleceń renderowania WebGL wysyłanych do karty graficznej na klatkę.',
    },
    tris: {
      key: 'tris',
      badge: 'Tris',
      title: 'Trójkąty 3D',
      desc: 'Łączna liczba trójkątów siatki 3D tworzących planety, księżyce i sondy.',
    },
    tex: {
      key: 'tex',
      badge: 'Tex',
      title: 'Tekstury 3D',
      desc: 'Aktywne tekstury powierzchni, chmur i pierścieni w pamięci karty graficznej.',
    },
    mem: {
      key: 'mem',
      badge: 'Mem',
      title: 'Pamięć podręczna',
      desc: 'Bieżące zużycie pamięci przeglądarki przez dane symulacji i trajektorii.',
    },
  },
}

export function getTelemetryMetricDetails(): TelemetryMetricDetails {
  const currentLang = (i18n.currentLanguage || 'en') as SupportedLanguage
  return TELEMETRY_METRIC_DETAILS[currentLang] || TELEMETRY_METRIC_DETAILS.en
}

export function buildTelemetryDetailListHtml(): string {
  const details = getTelemetryMetricDetails()
  const items = [details.fps, details.ms, details.calls, details.tris, details.tex, details.mem]
  return `
        <div class="ephemeris-detail-list telemetry-detail-list">
            ${items
              .map(
                (item) => `
                <div class="ephemeris-detail-item telemetry-detail-item" data-metric="${item.key}">
                    <div class="ephemeris-detail-head">
                        <span class="ephemeris-detail-badge" data-metric="${item.key}">${item.badge}</span>
                        <span class="ephemeris-detail-title">${item.title}</span>
                    </div>
                    <p class="ephemeris-detail-desc">${item.desc}</p>
                </div>`,
              )
              .join('')}
        </div>
    `
}
