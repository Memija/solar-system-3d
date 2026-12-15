import type { TranslationSchema } from '../../types'

export const deObservatoryInfo: Pick<
  TranslationSchema,
  'settingSummaries' | 'ephemerisTime' | 'telemetryMetrics'
> = {
  settingSummaries: {
    celestialNav:
      'Zielen, verfolgen und richten Sie die Kamera mit JPL-Ephemeriden auf Planeten, Monde und Sonden aus.',
    pauseResume:
      'Hält die Simulationszeit im gesamten Sonnensystem an, um exakte Planetenkonstellationen zu prüfen.',
    speedPresets: 'Kalibrierte Zeitstufen von Echtzeit 1:1 bis zu 1 Monat pro Sekunde.',
    timeSpeed: 'Feinfühlige Geschwindigkeitsregelung in Schritten von 0,005 Tagen/Sekunde.',
    jumpToDate:
      'Berechnet authentische Planetenkoordinaten für jedes historische oder zukünftige Datum.',
    ephemeris:
      'Eine Referenzkarte berechneter Himmelskoordinaten zur Bestimmung der exakten Positionen von Sonne, Mond, Planeten, Kometen und Raumsonden zu jedem historischen oder zukünftigen Datum.',
    showOrbits: 'Zeigt elliptische Kepler-Bahnen aller Himmelskörper im Raum an.',
    showMoons: 'Blendet 3D-Modelle und Umlaufbahnen natürlicher Monde um ihre Heimatwelten ein.',
    showConstellations:
      'Blendet klassische Sternbilder und Verbindungslinien auf der Himmelskugel ein.',
    showAsteroids: 'Rendert den Asteroidengürtel zwischen Mars und Jupiter mit Kirkwood-Lücken.',
    showKuiperBelt: 'Visualisiert die Eiskörper, Zwergplaneten und Kometen jenseits von Neptun.',
    showDwarfPlanets:
      'Zeigt Zwergplaneten wie Ceres, Pluto, Eris, Haumea und Makemake samt Bahnen an.',
    showComets: 'Rendert periodische Kometen mit dynamischen Ionenschweifen und Staubschweifen.',
    showSpacecraft:
      'Visualisiert Flugbahnen historischer Raumsonden wie Voyager 1, Cassini und New Horizons.',
    showMeteors: 'Rendert Sternschnuppen und Meteorschauer in der oberen Erdatmosphäre.',
    showTrails:
      'Zeichnet dynamische Bewegungsschweife zur Veranschaulichung orbitaler Geschwindigkeiten.',
    orbitFocus: 'Fixiert den Blickpunkt auf das Zielobjekt bei freier 3D-Drehung und Zoom.',
    surfaceView: 'Versetzt den Beobachter auf die Oberfläche des Planeten mit Blick zum Horizont.',
    freeCamera: 'Löst die Kamera für uneingeschränkten 6-Achsen-Flug durch den Raum.',
    cinematicTour: 'Automatische kinoreife Rundreise zu den Höhepunkten des Sonnensystems.',
    tourSpeed: 'Bestimmt die Verweildauer im Orbit der Himmelskörper während der Tour.',
    realisticDistances:
      'Schaltet zwischen didaktischer Ansicht und echtem physikalischen 1:1-Maßstab um.',
    showHabitableZone:
      'Visualisiert die lebensfreundliche Zone um die Sonne, in der flüssiges Wasser möglich ist.',
    showEclipticGrid: 'Blendet das Referenzgitter der Erdbahnebene um die Sonne ein.',
    enableBloom: 'Aktiviert atmosphärisches Leuchten, Sonnenkorona und HDR-Glanz.',
    realisticLighting:
      'Simuliert authentischen Strahlungsabfall und tiefschwarze Weltraumschatten.',
    showAxes: 'Blendet räumliche 3D-Koordinatenachsen (X: Rot, Y: Grün, Z: Blau) an der Sonne ein.',
    minimap: 'Aktiviert das taktische holografische Radarfenster unten rechts.',
    telemetry:
      'Zeigt technische Echtzeit-Metriken wie FPS (Bilder pro Sekunde), Frametime und GPU-Last (Grafikprozessor) an.',
    measureMode:
      'Misst astronomische Echtzeit-Entfernungen in AE und Millionen km zwischen zwei beliebigen Himmelskörpern.',
    audio:
      'Prozedurale Weltraum-Atmosphäre und Bedienklänge. Der Weltraum selbst ist still; dies ist eine künstlerische Sonifikation.',
    fullscreen: 'Erweitert das Observatorium auf den gesamten Bildschirm.',
    snapshot: 'Speichert die aktuelle Ansicht als Bilddatei.',
    shortcuts: 'Listet alle im Observatorium verfügbaren Tastaturkürzel auf.',
  },
  ephemerisTime: {
    jdBadge: 'JD',
    jdTitle: 'Julianisches Datum (JD)',
    jdDesc:
      'Eine fortlaufende Zählung der Tage seit dem 1. Januar 4713 v. Chr. um 12:00 Uhr UTC, mit der Astronomen exakte Zeitspannen über Jahrtausende ohne Schaltjahresabweichungen oder Kalenderabweichungen berechnen.',
    j2000Badge: 'J2000',
    j2000Title: 'J2000.0-Epochenabstand',
    j2000Desc:
      'Die genaue Anzahl der Tage vor (-) oder nach (+) dem 1. Januar 2000 um 12:00 Uhr UTC (JD 2451545,0) — der Standard-Referenzepoche der NASA JPL zur Berechnung aller Planetenbahnen.',
  },
  telemetryMetrics: {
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
  },
}
