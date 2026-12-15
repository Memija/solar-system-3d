import type { TranslationSchema } from '../../types'

export const idObservatoryInfo: Pick<
  TranslationSchema,
  'settingSummaries' | 'ephemerisTime' | 'telemetryMetrics'
> = {
  settingSummaries: {
    celestialNav:
      'Arahkan, lacak, dan kunci kamera ke planet, bulan, dan wahana antariksa dengan efemeris JPL.',
    pauseResume: 'Membekukan waktu simulasi tata surya untuk memeriksa kesejajaran presisi planet.',
    speedPresets: 'Preset laju waktu terkalibrasi dari waktu nyata 1:1 hingga 1 bulan per detik.',
    timeSpeed: 'Atur laju simulasi maju secara halus dalam kenaikan 0,005 hari/detik.',
    jumpToDate:
      'Hitung koordinat planet autentik untuk tanggal historis maupun masa depan lintas milenium.',
    ephemeris:
      'Tabel referensi koordinat benda langit terhitung untuk menentukan posisi presisi Matahari, Bulan, planet, komet, dan wahana antariksa pada tanggal historis maupun masa depan.',
    showOrbits: 'Menampilkan garis lintasan orbit Kepler elips untuk semua benda langit.',
    showMoons:
      'Menampilkan model 3D dan posisi orbit satelit alami yang mengitari planet induknya.',
    showConstellations: 'Menampilkan rasi bintang klasik dan garis asterisme di bola langit malam.',
    showAsteroids:
      'Menampilkan sabuk asteroid utama antara Mars dan Jupiter dengan celah Kirkwood.',
    showKuiperBelt:
      'Memvisualisasikan piringan luar benda es, planet kerdil, dan komet melewati Neptunus.',
    showDwarfPlanets:
      'Menampilkan planet kerdil termasuk Ceres, Pluto, Eris, Haumea, dan Makemake.',
    showComets:
      'Menampilkan komet periodik lengkap dengan ekor ion dan debu angin matahari dinamis.',
    showSpacecraft:
      'Memvisualisasikan lintasan penjelajah legendaris seperti Voyager 1, Cassini, dan New Horizons.',
    showMeteors: 'Menampilkan hujan meteor atmosfer yang meluncur melintasi atmosfer Bumi.',
    showTrails:
      'Menggambar jejak kecepatan dinamis di belakang benda langit yang menunjukkan selisih laju orbit.',
    orbitFocus:
      'Mengunci pelacakan kamera pada objek target dengan kebebasan rotasi dan zoom 3D penuh.',
    surfaceView:
      'Menempatkan pengamat di permukaan dunia target menghadap ke langit dan cakrawala.',
    freeCamera:
      'Melepaskan kamera untuk navigasi bebas enam derajat kebebasan melintasi antariksa.',
    cinematicTour:
      'Tur sinematik otomatis mengunjungi destinasi utama tata surya secara berurutan.',
    tourSpeed: 'Mengatur durasi pengamatan di orbit setiap benda langit selama tur otomatis.',
    realisticDistances:
      'Beralih antara jarak tampilan visual dan skala fisik astronomis sebenarnya 1:1.',
    showHabitableZone:
      'Memvisualisasikan zona Goldilocks di sekitar Matahari tempat air cair dapat bertahan.',
    showEclipticGrid: 'Menampilkan kisi koordinat bidang orbit Bumi mengelilingi Matahari.',
    enableBloom: 'Mengaktifkan pendaran atmosfer, suar matahari, dan efek cahaya HDR.',
    realisticLighting:
      'Mensimulasikan penurunan radiasi matahari hukum kuadrat terbalik dengan bayangan tajam.',
    showAxes:
      'Menampilkan sumbu koordinat kartesius 3D (X: Merah, Y: Hijau, Z: Biru) berpusat di Matahari.',
    minimap: 'Menampilkan radar taktis di sudut kanan bawah yang melacak benda langit terdekat.',
    telemetry:
      'Menampilkan metrik performa grafis real-time termasuk FPS (Frame Per Detik), waktu render, dan beban GPU (Unit Pemroses Grafis).',
    measureMode:
      'Mengukur jarak astronomis waktu nyata dalam SA dan juta km di antara dua benda langit yang dipilih.',
    audio:
      'Ambien luar angkasa prosedural dan isyarat suara antarmuka. Ruang angkasa sendiri sunyi; ini adalah sonifikasi artistik.',
    fullscreen: 'Memperluas observatorium hingga memenuhi seluruh layar.',
    snapshot: 'Menyimpan tampilan saat ini sebagai file gambar.',
    shortcuts: 'Menampilkan semua pintasan keyboard yang tersedia di observatorium.',
  },
  ephemerisTime: {
    jdBadge: 'JD',
    jdTitle: 'Tanggal Julian (JD)',
    jdDesc:
      'Hitungan hari berkelanjutan sejak tengah hari UTC pada 1 Januari 4713 SM, memungkinkan astronom menghitung selang waktu presisi lintas milenium tanpa kerumitan tahun kabisat atau kalender.',
    j2000Badge: 'J2000',
    j2000Title: 'Selisih Epos J2000.0',
    j2000Desc:
      'Jumlah hari presisi sebelum (-) atau sesudah (+) 1 Januari 2000 pukul 12:00 UTC (JD 2451545.0) — titik acuan standar NASA JPL untuk menghitung posisi orbit seluruh benda langit.',
  },
  telemetryMetrics: {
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
  },
}
