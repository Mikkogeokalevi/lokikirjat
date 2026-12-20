/* ============================================================
   kauppa-yhteinen.js — jaettu moduuli kaupalle (index/tuote/admin)
   Sisältää: tuoteluettelon oletukset, korin localStorage-kasittelyn,
   hintalaskennan apufunktiot ja asetusten normalisoinnin.
   ============================================================ */

export const EUR = new Intl.NumberFormat('fi-FI', { style: 'currency', currency: 'EUR' });

/* Kaupan yhteinen konfiguraatio — sama index/tuote-sivuilla (adminilla oma) */
export const KAUPPA_CONFIG = {
  firebase: {
    apiKey: "AIzaSyBYqAhcMBFeuN6lcXnV9ydP3ltG3zpbFc4",
    authDomain: "kalenteri-pasi.firebaseapp.com",
    projectId: "kalenteri-pasi",
    storageBucket: "kalenteri-pasi.firebasestorage.app",
    messagingSenderId: "1054742450874",
    appId: "1:1054742450874:web:67fd5799bb21fc28862883",
  },
  web3formsKey: "70c06f26-225d-444a-b1fa-c323a0c37b2d",
};

/* Firebase + asetusten lataus jaettuna — palauttaa {db} tai null */
export async function initFirebaseJaDb() {
  if (!KAUPPA_CONFIG.firebase.apiKey || !KAUPPA_CONFIG.firebase.projectId) return null;
  try {
    const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const { getFirestore } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    return getFirestore(initializeApp(KAUPPA_CONFIG.firebase));
  } catch (e) {
    console.warn('Firebase-alustus epäonnistui:', e);
    return null;
  }
}

export async function lataaAsetuksetDb(db, ASETUKSET) {
  if (!db) return false;
  try {
    const { doc, getDoc } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const snap = await getDoc(doc(db, 'asetukset', 'yleiset'));
    if (!snap.exists()) return false;
    Object.assign(ASETUKSET, yhdistaAsetukset(snap.data(), ASETUKSET));
    return true;
  } catch (e) {
    console.warn('Asetusten lataus epäonnistui — käytetään oletuksia:', e);
    return false;
  }
}

/* --- Tuotetyypit = tuotantoputket vihkotiedostot-automaatiossa ---
   vihko:      nitottu vihko — geocache_log_tilaus.html -pohja, 3 tiedostoa per nimimerkki
   lokipaperi: pitka lokilehti — geocache_lokipaperi.html -pohja, 1 tiedosto per nimimerkki
   Uudet tuotteet valitsevat naista — taysin uusi tuotantotyyppi vaatii aina myos koodia. */
export const TUOTETYYPIT = {
  vihko: 'vihko',
  lokipaperi: 'lokipaperi',
};

/* --- Viitenumerot — virallinen suomalainen pankkiviite ---
   Pohjan numerot kerrotaan oikealta vasemmalle painoilla 7,3,1,7,3,1...
   Tarkiste = summa vähennettynä seuraavasta täydestä kymmenestä (10 -> 0).
   Viite on mahdollisimman lyhyt: 3-numeroinen pohja + tarkiste = 4 numeroa (minimipituus).
   Törmäysriski hallitaan adminin duplikaattivarotuksella — avoimet tilaukset ovat harvassa. */
export function laskeViitteenTarkiste(pohja) {
  const painot = [7, 3, 1];
  const numerot = String(pohja).replace(/\D/g, '');
  let summa = 0;
  for (let i = 0; i < numerot.length; i++) {
    summa += Number(numerot[numerot.length - 1 - i]) * painot[i % 3];
  }
  return (10 - (summa % 10)) % 10;
}

export function luoViite() {
  const pohja = 100 + Math.floor(Math.random() * 900);
  return String(pohja) + laskeViitteenTarkiste(pohja);
}

/* näyttömuoto: ryhmitellään neljän numeron ryhmiin oikealta lukien (suomalainen konventio).
   Käytännössä viitteemme ovat 4-numeroisia eli ryhmittely ei koskaan näy — turvallisuusverkko.
   Vanhat kirjainmuotoiset viitteet (ennen v1.20) näytetään sellaisenaan. */
export function viiteNakyvin(v) {
  const s = String(v || '');
  if (/[^\d]/.test(s)) return s;
  if (s.length <= 4) return s;
  const ryhmat = [];
  for (let i = s.length; i > 0; i -= 4) {
    ryhmat.unshift(s.slice(Math.max(0, i - 4), i));
  }
  return ryhmat.join(' ');
}

/* --- Ostoskori-linkin lukumäärä yläpalkkiin — kutsutaan joka sivulla --- */
export function paivitaKoriLinkki() {
  const el = document.getElementById('koriMaara');
  if (!el) return;
  const maara = lueKori().reduce((yht, era) => yht + (Number(era.maara) || 0), 0);
  el.textContent = maara;
}

/* --- Oletustuoteluettelo — fallback jos Firestore ei lataudu.
   Adminissa tallennettu luettelo (asetukset/yleiset.tuotteet) korvaa taman. --- */
export const OLETUS_TUOTTEET = [
  {
    tunnus: 'vihko',
    nimi: 'Lokivihko',
    hinta: 2.0,
    lyhytKuvaus: 'nitottu pikkuvihko kansineen — valmis kätkövihko',
    kuva: 'esimerkki_tekstikansi.png',
    tyyppi: 'vihko',
    nimimerkki: true,
    kansi: true,
    piilossa: false,
    sisaltoHtml: `<p>Jokainen vihko on leikattu ja nitottu käsin. Vihkossa on:</p>
<p><strong>1. Kansi</strong> nimimerkilläsi tai omalla logollasi — kirjainkoko säilyy täsmälleen kuten sen kirjoitat (esim. <em>mikkokalevi</em> pienillä):</p>
<div class="esimerkit">
  <figure><img src="esimerkki_tekstikansi.png" alt="Esimerkki tekstikannesta"><figcaption>Tekstikansi: nimimerkki isona tekstinä</figcaption></figure>
  <figure><img src="esimerkki_logokansi.jpg" alt="Esimerkki logokannesta"><figcaption>Logokansi: oma kuvasi tai logosi</figcaption></figure>
</div>
<p><strong>2. FTF-sivu</strong> kannen takana — ensimmäinen löytäjä saa juhlistaa löydönsä:</p>
<div class="esimerkit"><figure><img src="esimerkki_ftf.png" alt="Esimerkki FTF-sivusta"></figure></div>
<p><strong>3. Lokisivut</strong> — 9 kirjausta per sivu, yhteensä 69 kirjattavaa sivua, ja nimimerkkisi tulostuu jokaisen sivun alalaitaan:</p>
<div class="esimerkit"><figure><img src="esimerkki_lokisivu.png" alt="Esimerkki lokisivusta"></figure></div>
<p><strong>4. Infosivu</strong> takakannessa — löytäjäopas, paikka kätkön GC-koodille ja QR-koodi geocaching.comiin:</p>
<div class="esimerkit"><figure><img src="esimerkki_infosivu.png" alt="Esimerkki infosivusta"></figure></div>`,
  },
  {
    tunnus: 'lokipaperi',
    nimi: 'Lokipaperi',
    hinta: 1.0,
    lyhytKuvaus: 'pitkä kaksipuoleinen lokilehti — leikkaat itse kahtia',
    kuva: 'esimerkki_lokipaperi.png',
    tyyppi: 'lokipaperi',
    nimimerkki: true,
    kansi: true,
    piilossa: false,
    sisaltoHtml: `<p>Lokipaperi on pitkä kaksipuoleinen lokilehti omalla nimimerkilläsi — kätevä valmis loki kätköön ilman vihon nitomista. Saat tulosteen leikkaamattomana A4-arkkina ja leikkaat sen itse kahtia valmista leikkuuviivaa pitkin — yhdestä tulosteesta tulee <strong>kaksi samanlaista lehteä</strong> samalla nimimerkilläsi.</p>
<p><strong>Etupuoli:</strong> nimimerkkisi (tai logosi) isona, FTF-merkintäpaikka ensimmäiselle löytäjälle ja kolme palstaa lokiviivoja — yhteensä noin 80 kirjausruutua per lehti:</p>
<div class="esimerkit">
  <figure><img src="esimerkki_lokipaperi.png" alt="Esimerkki lokipaperin etupuolesta"><figcaption>Lokipaperin etupuoli — lehti on 105 × 297 mm</figcaption></figure>
</div>
<p><strong>Takapuoli:</strong> ohjeteksti löytäjälle, paikka kätkön GC-koodille, QR-koodi geocaching.comiin ja kolme palstaa lisää lokiviivoja — kapasiteettia riittää pitkäikäiseen kätköön:</p>
<div class="esimerkit">
  <figure><img src="esimerkki_lokipaperi_taka.png" alt="Esimerkki lokipaperin takapuolesta"><figcaption>Lokipaperin takapuoli — ohjeet ja lisää lokiviivoja</figcaption></figure>
</div>
<p><strong>Näin käytät:</strong> leikkaa tuloste leikkuuviivaa pitkin kahtia, taivuta tai rullaa lehti kätköpurkkiin sopivaksi — valmista. Sopii erityisen hyvin putkiloihin ja muihin pitkiin purkkeihin, joihin pikkuvihko ei mahdu.</p>`,
  },
];

/* --- Tuoteluettelon normalisointi: varmistetaan kentat ja tyypit --- */
export function normalisoiTuote(t) {
  if (!t || !t.tunnus || !t.nimi) return null;
  const tulos = {
    tunnus: String(t.tunnus).trim(),
    nimi: String(t.nimi).trim(),
    hinta: Number(t.hinta) || 0,
    lyhytKuvaus: String(t.lyhytKuvaus || ''),
    kuva: String(t.kuva || ''),
    tyyppi: t.tyyppi === 'lokipaperi' ? 'lokipaperi' : 'vihko',
    nimimerkki: t.nimimerkki !== false,
    kansi: t.kansi !== false,
    piilossa: t.piilossa === true,
    sisaltoHtml: String(t.sisaltoHtml || ''),
    kuvat: Array.isArray(t.kuvat) && t.kuvat.length ? t.kuvat.map(String) : null,
  };
  // vuorottelevat esimerkkikuvat sisäänrakennetuille tuotetyypeille — etusivun kortti
  // kierrättää niitä ristiinhäivytyksellä; kuva-kenttä pysyy ensimmäisenä yhteensopivuuden vuoksi
  if (!tulos.kuvat) {
    if (tulos.tyyppi === 'lokipaperi') tulos.kuvat = ['esimerkki_lokipaperi.png', 'esimerkki_lokipaperi_taka.png'];
    else if (tulos.tyyppi === 'vihko') tulos.kuvat = ['esimerkki_tekstikansi.png', 'esimerkki_logokansi.jpg'];
    else tulos.kuvat = tulos.kuva ? [tulos.kuva] : [];
  }
  // vanhoihin Firestore-tallenteisiin päivitysilssi: lokipaperin esittelystä puuttuu
  // takapuolen esimerkkikuva — liitetään se takapuoli-kappaleen perään jos se puuttuu
  if (tulos.tyyppi === 'lokipaperi' && tulos.sisaltoHtml && !tulos.sisaltoHtml.includes('esimerkki_lokipaperi_taka.png')) {
    const ankkuri = 'kapasiteettia riittää pitkäikäiseen kätköön.</p>';
    const lisays = ankkuri + '<div class="esimerkit"><figure><img src="esimerkki_lokipaperi_taka.png" alt="Esimerkki lokipaperin takapuolesta"><figcaption>Lokipaperin takapuoli — ohjeet ja lisää lokiviivoja</figcaption></figure></div>';
    if (tulos.sisaltoHtml.includes(ankkuri)) tulos.sisaltoHtml = tulos.sisaltoHtml.replace(ankkuri, lisays);
  }
  return tulos;
}

export function normalisoiTuotteet(lista) {
  if (!Array.isArray(lista)) return OLETUS_TUOTTEET.map(normalisoiTuote);
  const tulos = lista.map(normalisoiTuote).filter(Boolean);
  return tulos.length ? tulos : OLETUS_TUOTTEET.map(normalisoiTuote);
}

export function haeTuote(tuotteet, tunnus) {
  return (tuotteet || []).find(t => t.tunnus === tunnus) || null;
}

/* --- Ostoskori localStoragessa — säilyy sivulta toiselle ---
   kori-alkio: { tunnus, nimi (snapshot), tyyppi, rivit:[{nimimerkki,maara}], kansityyppi, maara } */
const KORI_AVAIN = 'lokikirja-kori-v1';

export function lueKori() {
  try {
    const data = JSON.parse(localStorage.getItem(KORI_AVAIN) || '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(e => e && e.tunnus && Array.isArray(e.rivit) && e.rivit.length);
  } catch (e) {
    return [];
  }
}

export function tallennaKori(kori) {
  try {
    localStorage.setItem(KORI_AVAIN, JSON.stringify(kori));
  } catch (e) { /* localStorage voi olla estetty — sivu toimii silti istunnon ajan */ }
}

export function tyhjennaKori() {
  try { localStorage.removeItem(KORI_AVAIN); } catch (e) {}
}

/* --- Erän hintalaskenta ---
   era: {tunnus, maara, kansityyppi} — tuote: luettelosta, paperi: {lisahinta}, logoLisa asetuksista */
export function eraHinta(era, tuote, paperiLisaKpl, logoLisaKpl) {
  const perus = tuote ? tuote.hinta : 0;
  const logoL = era.kansityyppi === 'logo' ? (logoLisaKpl || 0) : 0;
  const yksilo = perus + (paperiLisaKpl || 0) + logoL;
  return { perus, paperiLisa: paperiLisaKpl || 0, logoLisa: logoL, yksilo, summa: Math.round(yksilo * era.maara * 100) / 100 };
}

export function eraRivitTeksti(era) {
  return era.rivit.map(r => `${r.nimimerkki} ×${r.maara}`).join(', ');
}

/* --- Tilauksen erien normalisointi — toimii seka uusille ostoskoritilauksille
   etta vanhoille yksituotteisille (ennen ostoskoria tehdyille) --- */
export function tilausOsat(t) {
  if (Array.isArray(t.osat) && t.osat.length) return t.osat;
  const onLokipaperi = t.tuote === 'lokipaperi';
  return [{
    tunnus: onLokipaperi ? 'lokipaperi' : 'vihko',
    tuote: t.tuote || 'vihko',
    tyyppi: onLokipaperi ? 'lokipaperi' : 'vihko',
    rivit: (t.rivit && t.rivit.length) ? t.rivit : [{ nimimerkki: t.nimimerkki || '', maara: t.maara || 1 }],
    kansityyppi: t.kansityyppi || 'teksti',
    maara: t.maara || 1,
  }];
}

/* osan tuotantotyyppi: tallennettu -> luettelosta -> vanha tuote-kentta -> vihko */
export function osaTyyppi(osa, tuotteet) {
  if (osa.tyyppi) return osa.tyyppi;
  const t = osa.tunnus ? haeTuote(tuotteet || [], osa.tunnus) : null;
  if (t) return t.tyyppi;
  if (osa.tuote === 'lokipaperi' || osa.tunnus === 'lokipaperi') return 'lokipaperi';
  return 'vihko';
}

/* osan nayttonimi: tallennettu -> luettelosta -> legacy */
export function osaNimi(osa, tuotteet) {
  if (osa.nimi) return osa.nimi;
  const t = osa.tunnus ? haeTuote(tuotteet || [], osa.tunnus) : null;
  if (t) return t.nimi;
  return (osa.tuote === 'lokipaperi' || osa.tunnus === 'lokipaperi') ? 'Lokipaperi' : 'Lokivihko';
}

/* --- Asetusten yhdistäminen Firestore-dokumentista — palauttaa täydennetyn olion --- */
export function yhdistaAsetukset(d, ASETUKSET) {
  const A = { ...ASETUKSET };
  if (d.email) A.email = d.email;
  if (typeof d.postikulut === 'number') A.postikulut = d.postikulut;
  if (d.tilinumeroIban) A.tilinumeroIban = d.tilinumeroIban;
  if (d.maksunsaaja) A.maksunsaaja = d.maksunsaaja;
  if (typeof d.mobilepayKaytossa === 'boolean') A.mobilepayKaytossa = d.mobilepayKaytossa;
  if (typeof d.postitusKaytossa === 'boolean') A.postitusKaytossa = d.postitusKaytossa;
  if (Array.isArray(d.alennuskoodit)) A.alennuskoodit = d.alennuskoodit.filter(k => k.koodi && k.prosentti > 0);
  if (Array.isArray(d.paperit)) A.paperit = d.paperit.filter(p => p && p.nimi);
  if (typeof d.logoLisahinta === 'number') A.logoLisahinta = d.logoLisahinta;
  if (typeof d.lokipaperiHinta === 'number') A.lokipaperiHinta = d.lokipaperiHinta;
  if (d.mobilepayNumero) A.mobilepayNumero = d.mobilepayNumero;
  if (Array.isArray(d.hintaPorras) && d.hintaPorras.length && d.hintaPorras.every(p => p.min >= 1 && p.kplHinta >= 0)) {
    A.hintaPorras = [...d.hintaPorras].sort((a, b) => a.min - b.min);
  }
  if (Array.isArray(d.tuotteet)) A.tuotteet = normalisoiTuotteet(d.tuotteet);
  return A;
}
