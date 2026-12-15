import type { SupportedLanguage } from '../../i18n/types'
import type { EphemerisTimeDetails } from '../../types'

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
      'Eine fortlaufende Zählung der Tage seit dem 1. Januar 4713 v. Chr. um 12:00 Uhr UTC, mit der Astronomen exakte Zeitspannen über Jahrtausende ohne Schaltjahresabweichungen oder Kalenderabweichungen berechnen.',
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
