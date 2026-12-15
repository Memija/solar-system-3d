import type { SupportedLanguage } from '../../i18n/types'
import type { TelemetryMetricDetails, TelemetryMetricKey } from '../../types'

type MetricCopy = Record<TelemetryMetricKey, { title: string; desc: string }>

const METRIC_BADGES: Record<TelemetryMetricKey, string> = {
  fps: 'FPS',
  ms: 'ms',
  calls: 'Calls',
  tris: 'Tris',
  tex: 'Tex',
  mem: 'Mem',
}

function buildMetricDetails(copy: MetricCopy): TelemetryMetricDetails {
  const keys: TelemetryMetricKey[] = ['fps', 'ms', 'calls', 'tris', 'tex', 'mem']
  return keys.reduce((acc, key) => {
    acc[key] = {
      key,
      badge: METRIC_BADGES[key],
      title: copy[key].title,
      desc: copy[key].desc,
    }
    return acc
  }, {} as TelemetryMetricDetails)
}

export const TELEMETRY_METRIC_DETAILS: Record<SupportedLanguage, TelemetryMetricDetails> = {
  en: buildMetricDetails({
    fps: {
      title: 'Frames Per Second',
      desc: 'Images rendered per second (≥50 smooth, 30–49 moderate, <30 heavy load).',
    },
    ms: {
      title: 'Frame Time',
      desc: 'Milliseconds needed to compute and draw one frame (16.6 ms equals 60 FPS).',
    },
    calls: {
      title: 'Draw Calls',
      desc: 'WebGL render batches sent from the processor to the graphics card each frame.',
    },
    tris: {
      title: '3D Triangles',
      desc: 'Total polygon triangles forming planets, moons, rings, and spacecraft.',
    },
    tex: {
      title: '3D Textures',
      desc: 'Active surface, cloud, ring, and starfield maps loaded in graphics memory.',
    },
    mem: {
      title: 'Memory Usage',
      desc: 'Current browser memory allocated for orbital mechanics and simulation state.',
    },
  }),
  bs: buildMetricDetails({
    fps: {
      title: 'Sličica u sekundi',
      desc: 'Broj 3D slika u sekundi (≥50 glatko, 30–49 umjereno, <30 veliko opterećenje).',
    },
    ms: {
      title: 'Vrijeme sličice',
      desc: 'Vrijeme u milisekundama za iscrtavanje jedne sličice (16,6 ms odgovara 60 FPS).',
    },
    calls: {
      title: 'Pozivi iscrtavanja',
      desc: 'Broj WebGL komandi za crtanje koje procesor šalje grafičkoj kartici po sličici.',
    },
    tris: {
      title: '3D trouglovi',
      desc: 'Ukupan broj poligonalnih trouglova koji grade planete, mjesece i letjelice.',
    },
    tex: {
      title: '3D teksture',
      desc: 'Aktivne mape površina planeta, oblaka i prstenova u grafičkoj memoriji.',
    },
    mem: {
      title: 'Radna memorija',
      desc: 'Trenutna potrošnja radne memorije preglednika za fiziku i putanje.',
    },
  }),
  sr: buildMetricDetails({
    fps: {
      title: 'Сличица у секунди',
      desc: 'Број 3D слика у секунди (≥50 глатко, 30–49 умерено, <30 велико оптерећење).',
    },
    ms: {
      title: 'Време сличице',
      desc: 'Време у милисекундама за исцртавање једне сличице (16,6 ms одговара 60 FPS).',
    },
    calls: {
      title: 'Позиви исцртавања',
      desc: 'Број WebGL команди за цртање које процесор шаље графичкој картици по сличици.',
    },
    tris: {
      title: '3D троуглови',
      desc: 'Укупан број полигоналних троуглова који граде планете, месеце и летелице.',
    },
    tex: {
      title: '3D текстуре',
      desc: 'Активне мапе површина планета, облака и прстенова у графичкој меморији.',
    },
    mem: {
      title: 'Радна меморија',
      desc: 'Тренутна потрошња радне меморије прегледача за физику и путање.',
    },
  }),
  de: buildMetricDetails({
    fps: {
      title: 'Bilder pro Sekunde',
      desc: 'Gerenderte 3D-Bilder pro Sekunde (≥50 flüssig, 30–49 moderat, <30 hohe Last).',
    },
    ms: {
      title: 'Bildzeit',
      desc: 'Berechnungszeit in Millisekunden für ein einzelnes Bild (16,6 ms = 60 FPS).',
    },
    calls: {
      title: 'Zeichenbefehle',
      desc: 'Anzahl der WebGL-Renderbefehle, die pro Bild an die Grafikkarte gesendet werden.',
    },
    tris: {
      title: '3D-Dreiecke',
      desc: 'Gesamtzahl der Polygondreiecke für Planeten, Monde, Ringe und Raumsonden.',
    },
    tex: {
      title: '3D-Texturen',
      desc: 'Aktive Oberflächentexturen, Wolkentexturen und Ringtexturen im Grafikspeicher.',
    },
    mem: {
      title: 'Arbeitsspeicher',
      desc: 'Aktueller Speicherbedarf des Browsers für Simulationsdaten und Ephemeriden.',
    },
  }),
  id: buildMetricDetails({
    fps: {
      title: 'Frame per Detik',
      desc: 'Jumlah gambar 3D per detik (≥50 mulus, 30–49 sedang, <30 beban berat).',
    },
    ms: {
      title: 'Waktu Frame',
      desc: 'Waktu dalam milidetik untuk merender satu frame (16,6 ms setara 60 FPS).',
    },
    calls: {
      title: 'Perintah Gambar',
      desc: 'Jumlah instruksi render WebGL yang dikirim ke kartu grafis setiap frame.',
    },
    tris: {
      title: 'Segitiga 3D',
      desc: 'Total poligon segitiga pembentuk geometri planet, bulan, cincin, dan wahana.',
    },
    tex: {
      title: 'Tekstur 3D',
      desc: 'Peta permukaan planet, awan, dan cincin yang aktif di memori kartu grafis.',
    },
    mem: {
      title: 'Penggunaan Memori',
      desc: 'Pemakaian memori peramban saat ini untuk perhitungan orbit dan simulasi.',
    },
  }),
  pl: buildMetricDetails({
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
  }),
}
