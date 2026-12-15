import type { TranslationSchema } from '../../types'

export const bsObservatoryInfo: Pick<
  TranslationSchema,
  'settingSummaries' | 'ephemerisTime' | 'telemetryMetrics'
> = {
  settingSummaries: {
    celestialNav:
      'Ciljajte, pratite i usmjerite kameru na planete, mjesece i letjelice prema JPL efemeridama.',
    pauseResume:
      'Zaustavlja vrijeme simulacije u cijelom Sunčevom sistemu radi pregleda tačnih položaja planeta.',
    speedPresets:
      'Kalibrisane brzine protoka vremena od realnog vremena 1:1 do 1 mjeseca u sekundi.',
    timeSpeed: 'Glatko podešavanje brzine simulacije u finim koracima od 0.005 dana/sekundi.',
    jumpToDate:
      'Izračunajte autentične koordinate planeta za bilo koji historijski ili budući datum.',
    ephemeris:
      'Referentna tabela izračunatih nebeskih koordinata koja određuje tačne položaje Sunca, Mjeseca, planeta, kometa i letjelica za bilo koji historijski ili budući datum.',
    showOrbits: 'Prikazuje eliptične Keplerove orbitalne putanje za sva nebeska tijela.',
    showMoons: 'Prikazuje 3D modele i orbitalne položaje prirodnih satelita oko matičnih planeta.',
    showConstellations:
      'Prikazuje klasična zvjezdana sazviježđa i linije asterizama na nebeskoj sferi.',
    showAsteroids:
      'Prikazuje glavni asteroidni pojas između Marsa i Jupitera sa Kirkvudovim pukotinama.',
    showKuiperBelt:
      'Vizualizira prostrani pojas ledenih tijela, patuljastih planeta i kometa iza Neptuna.',
    showDwarfPlanets:
      'Prikazuje patuljaste planete uključujući Cereru, Pluton, Eridu, Haumeu i Makemake.',
    showComets: 'Prikazuje periodične komete sa dinamičkim jonskim i prašinskim repovima.',
    showSpacecraft:
      'Vizualizira putanje historijskih sondi uključujući Voyager 1, Cassini i New Horizons.',
    showMeteors: 'Prikazuje meteorske pljuskove i zvijezde padalice u Zemljinoj atmosferi.',
    showTrails:
      'Iscrtava dinamičke tragove brzine iza tijela koji dočaravaju razlike u orbitalnim brzinama.',
    orbitFocus:
      'Zaključava praćenje kamere na odabrano tijelo uz slobodno orbitalno rotiranje i zumiranje.',
    surfaceView:
      'Postavlja posmatrača na površinu odabranog svijeta gledajući prema nebu i horizontu.',
    freeCamera: 'Odvaja kameru za potpuno slobodan let sa šest stepeni slobode kroz duboki svemir.',
    cinematicTour:
      'Automatska filmska tura koja sekvencijalno obilazi najvažnije destinacije Sunčevog sistema.',
    tourSpeed: 'Podešava trajanje zadržavanja kamere u orbiti svakog tijela tokom automatske ture.',
    realisticDistances: 'Prebacuje između umjetničkog prikaza i stvarne astronomske razmjere 1:1.',
    showHabitableZone:
      'Prikazuje nastanjivu zonu oko Sunca u kojoj tečna voda može postojati na planetama.',
    showEclipticGrid: 'Prikazuje referentnu koordinatnu mrežu ravni Zemljine orbite oko Sunca.',
    enableBloom: 'Uključuje atmosferski sjaj, bljeskove Sunca i svjetlosni Bloom efekat.',
    realisticLighting:
      'Simulira realistično opadanje sunčevog zračenja uz oštre, prirodne svemirske sjenke.',
    showAxes:
      'Prikazuje 3D Kartezijeve koordinatne ose (X: crvena, Y: zelena, Z: plava) sa centrom u Suncu.',
    minimap: 'Prikazuje taktički radarski ekran u donjem desnom uglu sa prikazom obližnjih tijela.',
    telemetry:
      'Prikazuje performanse grafičkog enginea uključujući FPS (broj sličica u sekundi), vrijeme renderovanja i GPU (grafički procesor) memoriju.',
    measureMode:
      'Mjeri astronomske udaljenosti u realnom vremenu (u AJ i milionima km) između bilo koja dva odabrana nebeska tijela.',
    audio:
      'Proceduralni ambijent dubokog svemira i zvučni signali sučelja. Sam svemir je nijem; ovo je umjetnička sonifikacija.',
    fullscreen: 'Proširuje opservatoriju na cijeli ekran za potpuni doživljaj.',
    snapshot: 'Snima trenutni prikaz kao slikovnu datoteku.',
    shortcuts: 'Prikazuje sve prečice na tastaturi dostupne u opservatoriji.',
  },
  ephemerisTime: {
    jdBadge: 'JD',
    jdTitle: 'Julijanski datum (JD)',
    jdDesc:
      'Neprekidni broj dana proteklih od podneva (UTC) 1. januara 4713. p.n.e., što astronomima omogućava tačan izračun vremenskih razmaka kroz milenije bez kalendarskih nepravilnosti i prestupnih godina.',
    j2000Badge: 'J2000',
    j2000Title: 'Pomak od epohe J2000.0',
    j2000Desc:
      'Tačan broj dana prije (-) ili poslije (+) 1. januara 2000. u 12:00 UTC (JD 2451545.0) — standardne NASA JPL referentne tačke iz koje se izračunavaju sve orbitalne putanje.',
  },
  telemetryMetrics: {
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
  },
}
