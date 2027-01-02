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
    const { initializeApp, getApps } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const { getFirestore } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const app = getApps().length ? getApps()[0] : initializeApp(KAUPPA_CONFIG.firebase);
    return getFirestore(app);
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
    // eräsaldot elävät erillisessä varasto-kokoelmassa (asiakkaan täytyy voida
    // vähentää niitä tilauksen yhteydessä — asetuksiin hän ei saa kirjoittaa).
    // sulautetaan saldot paperien nimiin — epäonnistuminen ei kaada kauppaa
    try {
      const saldot = await lataaVarastoSaldot(db);
      if (Object.keys(saldot).length) {
        ASETUKSET.paperit = yhdistaVarastoSaldot(ASETUKSET.paperit, saldot);
      }
    } catch (e) {
      console.warn('Varastosaldojen lataus epäonnistui — näytetään asetusten arvot:', e);
    }
    return true;
  } catch (e) {
    console.warn('Asetusten lataus epäonnistui — käytetään oletuksia:', e);
    return false;
  }
}

/* --- Erävarasto erillisessä varasto-kokoelmassa ---
   Miksi: asiakkaan selaimen täytyy voida vähentää saldoa tilauksen yhteydessä,
   mutta asetukset/yleiset-dokumenttiin kirjoitus on vain adminille.
   varasto/<varastoId> -dokumentit: { saldo: numero, nimi: lukunäyttöä varten }.
   Firestore-säännöt sallivat julkisen päivityksen VAIN kun saldo pienenee
   eikä mene alle nollan — ylimyynti estyy tietokannan tasolla.
   varastoId on pysyvä satunnainen tunniste: paperin uudelleennimeäminen
   ei katkaise saldoseurantaa. */
export function varmistaVarastoId(paperi) {
  if (!paperi.varastoId) {
    paperi.varastoId = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }
  return paperi.varastoId;
}

// hakee kaikki varastosaldot: { varastoId: saldo }
export async function lataaVarastoSaldot(db) {
  if (!db) return {};
  const { collection, getDocs } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
  const snap = await getDocs(collection(db, 'varasto'));
  const saldot = {};
  snap.forEach(d => {
    const v = Number(d.data().saldo);
    if (!isNaN(v)) saldot[d.id] = v;
  });
  return saldot;
}

// sulauttaa varasto-kokoelman saldot paperilistan saldo-kenttiin (kopioina) —
// varasto-kokoelman arvo voittaa aina paperiin mahdollisesti upotetun legacy-arvon
export function yhdistaVarastoSaldot(paperit, saldot) {
  return (paperit || []).map(p =>
    p.varastoId && typeof saldot[p.varastoId] === 'number'
      ? { ...p, saldo: saldot[p.varastoId] }
      : { ...p });
}

/* --- Tuotetyypit = tuotantoputket vihkotiedostot-automaatiossa ---
   vihko:      nidottu vihko — geocache_log_tilaus.html -pohja, 3 tiedostoa per nimimerkki
   lokipaperi: pitka lokilehti — geocache_lokipaperi.html -pohja, 1 tiedosto per nimimerkki
   bisonloki:  bison-/mikrolokikaistaleet — geocache_bisonloki(_pysty).html -pohjat,
               1 tiedosto per nimimerkki+malli — rivilla on malli-kentta (vaaka/pysty),
               1 kpl = yksi arkki = 12 kaistaletta samalla nimimerkilla
   mikrovihko: mikrolokivihko 35x50mm — geocache_mikrovihko.html -pohja, 1 tiedosto per nimimerkki,
               1 kpl = yksi arkki = 25 sivua = yksi vihko — sidonta ylareunasta, tuotteistettu
               PYSTY-versiona (vaaka-valitsin on vain tyokalupohjassa)
   bisonvihko: bisonlokivihko — geocache_bisonvihko_pysty.html -pohja, 1 tiedosto per nimimerkki,
               1 era = yksi arkki = 4 kolmisivuista vihkoa (kansi+valilehti+takakansi) jotka
               mahtuvat bison-purkkiin — vain pysty-versio tuotteistettu
   rullavihko: rullavihko — geocache_rullavihko_pysty.html -pohja, 1 tiedosto per nimimerkki,
               1 kpl = yksi arkki = kansi + 10 sisasivua + takakansi rullattavaksi isompiin
               kaytkoihin — vain pysty-versio tuotteistettu
   lahjakortti: ei tuotantoputkea — kortti tulostetaan kasin generaattorilla ja
                koodi luodaan adminissa; ei nimimerkki-/kansi-/paperivalintoja
   Uudet tuotteet valitsevat naista — taysin uusi tuotantotyyppi vaatii aina myos koodia. */
export const TUOTETYYPIT = {
  vihko: 'vihko',
  lokipaperi: 'lokipaperi',
  bisonloki: 'bisonloki',
  mikrovihko: 'mikrovihko',
  bisonvihko: 'bisonvihko',
  rullavihko: 'rullavihko',
  lahjakortti: 'lahjakortti',
};

/* paperivalinta ja varastoseuranta koskevat vain vihko-putken tuotteita —
   lahjakortti tms. tulostetaan omalla tyokulullaan eika varastoa kuluteta */
export function tyyppiKayttaaPaperia(tyyppi) {
  return tyyppi === 'vihko' || tyyppi === 'lokipaperi' || tyyppi === 'bisonloki' || tyyppi === 'mikrovihko' || tyyppi === 'bisonvihko' || tyyppi === 'rullavihko' || tyyppi === 'pakasterasiavihko';
}

/* maaran yksikko osatyypin mukaan — kayta TATA aina kun tulostat maaran
   (kpl-teksti, kuitti, sahkopostit) ettei era-tyyppisille tule "kpl"-virhetta */
export function osaYksikko(tyyppi) {
  return tyyppi === 'mikrovihko' || tyyppi === 'pakasterasiavihko' ? 'vihkoa' : tyyppi === 'bisonloki' ? 'arkkia' : tyyppi === 'bisonvihko' || tyyppi === 'lokipaperi' ? 'erää' : 'kpl';
}

/* hintanayton yksikko nominatiivissa ("2,00 €/erä") — eramyonnissa
   (bisonvihko 4 vihkoa/erä, lokipaperi 2 lehteä/erä) /kpl oli virheellinen */
export function hintaYksikko(tyyppi) {
  return tyyppi === 'bisonvihko' || tyyppi === 'lokipaperi' ? '/erä'
    : tyyppi === 'bisonloki' ? '/arkki'
    : tyyppi === 'mikrovihko' ? '/vihko'
    : '/kpl';
}

/* "alk. "-etuliite kun tuotteen hinta voi nousta valinnoista ylöspäin
   (lisähintainen paperilaatu tai logokansi) — näytetty hinta on alin mahdollinen.
   summat-tuotteet ohitetaan: niille näytetään jo "alk." tai hintahaarukka. */
export function alkaenPrefix(t, ASETUKSET) {
  if (!t || !ASETUKSET || (t.summat && t.summat.length)) return '';
  if (tyyppiKayttaaPaperia(t.tyyppi) && (ASETUKSET.paperit || []).some(p => !p.piilossa && Number(p.lisahinta) > 0)) return 'alk. ';
  if (t.kansi !== false && t.logoKaytossa !== false && ASETUKSET.logoKaytossa !== false && Number(ASETUKSET.logoLisahinta) > 0) return 'alk. ';
  return '';
}

/* --- Miitit — kätköilytapaamiset joissa kauppias on tavattavissa (v1.63) ---
   asetukset/yleiset.miitit = [{nimi, pvm(yyyy-mm-dd), aika}] — julkinen luku.
   Merkkijonovertailu toimii koska pvm on ISO-muotoinen. */
export function tulevatMiitit(lista) {
  const tanaan = new Date().toLocaleDateString('sv-SE'); // paikallinen paiva — UTC osui aamuyolla edelliselle
  return (Array.isArray(lista) ? lista : [])
    .filter(m => m && m.nimi && m.pvm && m.pvm >= tanaan)
    .slice()
    .sort((a, b) => (a.pvm + String(a.aika || '')).localeCompare(b.pvm + String(b.aika || '')));
}
/* miitit joihin tilaus ehtii valmistua: >= 3 vrk päässä. SAMA raja kaupan
   näyttölistassa ja kassan valinnoissa — epäjohdonmukaisuus aiheutti sen että
   kauppa mainosti miittiä johon ei voinut enää tilata, ja kassan valintaindeksit
   viittasivat eri listaan kuin lähetys luki (väärä miitti tilaukseen!) */
export function tilattavissaOlevatMiitit(lista) {
  const raja = new Date(Date.now() + 3 * 864e5).toLocaleDateString('sv-SE');
  return tulevatMiitit(lista).filter(m => m.pvm >= raja);
}
export function miittiPvmSuomeksi(pvm) {
  const osat = String(pvm || '').split('-');
  return osat.length === 3 ? Number(osat[2]) + '.' + Number(osat[1]) + '.' + osat[0] : String(pvm || '');
}
export function miittiTeksti(m) {
  return m.nimi + ' — ' + miittiPvmSuomeksi(m.pvm) + (m.aika ? ' klo ' + m.aika : '');
}
// Google Maps -linkki koordinaateille (GPX-tuonti tallentaa lat/lon miittiin)
export function miittiKarttaUrl(m) {
  if (m.lat == null || m.lon == null) return null;
  return 'https://www.google.com/maps?q=' + m.lat + ',' + m.lon;
}
/* koordinaattimuodot: data on aina desimaalia (lat/lon numerot),
   geokakkoilijan DDM-muoto "N 64° 58.701 E 025° 33.664" on pelkkaa nayttoa.
   parsija hyvaksyy molemmat: DDM (N/S/E/W-kirjaimin) TAI pelkat desimaalit. */
export function parseKoordinaatit(syote) {
  const s = String(syote || '').trim();
  if (!s) return null;
  const ddm = s.match(/([NS])\s*(\d{1,3})\s*[°ºo]?\s*(\d+[.,]?\d*)['′]?\s+([EW])\s*(\d{1,3})\s*[°ºo]?\s*(\d+[.,]?\d*)['′]?/i);
  if (ddm) {
    let lat = Number(ddm[2]) + parseFloat(ddm[3].replace(',', '.')) / 60;
    let lon = Number(ddm[5]) + parseFloat(ddm[6].replace(',', '.')) / 60;
    if (ddm[1].toUpperCase() === 'S') lat = -lat;
    if (ddm[4].toUpperCase() === 'W') lon = -lon;
    return { lat, lon };
  }
  const dec = s.match(/(-?\d+[.,]?\d*)\s*[,;\s]\s*(-?\d+[.,]?\d*)/);
  if (dec) {
    const lat = parseFloat(dec[1].replace(',', '.')), lon = parseFloat(dec[2].replace(',', '.'));
    if (!isNaN(lat) && !isNaN(lon)) return { lat, lon };
  }
  return null;
}
export function koordinaatitDDM(lat, lon) {
  const fmt = (v, pos, neg, leveys) => {
    const a = Math.abs(v);
    const deg = Math.floor(a);
    const min = ((a - deg) * 60).toFixed(3);
    return (v < 0 ? neg : pos) + ' ' + String(deg).padStart(leveys, '0') + '° ' + min;
  };
  return fmt(lat, 'N', 'S', 2) + ' ' + fmt(lon, 'E', 'W', 3);
}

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
    nimi: 'Pet-lokivihko',
    hinta: 2.0,
    lyhytKuvaus: 'nidottu pikkuvihko kansineen — valmis kätkövihko',
    kuva: 'esimerkki_tekstikansi.png',
    tyyppi: 'vihko',
    nimimerkki: true,
    kansi: true,
    piilossa: false,
    sisaltoHtml: `<p>Jokainen vihko on leikattu ja nidottu käsin. Vihkossa on:</p>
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
    lyhytKuvaus: 'pitkä kaksipuoleinen lokilehti — yksi tilausyksikkö = 2 valmista lehteä, mahtuu pet-purkkiin',
    kuva: 'esimerkki_lokipaperi.png',
    tyyppi: 'lokipaperi',
    nimimerkki: true,
    kansi: true,
    piilossa: false,
    sisaltoHtml: `<p>Lokipaperi on pitkä kaksipuoleinen lokilehti omalla nimimerkilläsi — kätevä valmis loki kätköön ilman vihon nitomista. <strong>Yksi tilausyksikkö (1,0 €) = kaksi samanlaista valmiiksi leikattua lehteä</strong> samalla nimimerkilläsi — saat ne käyttövalmiina, ei leikkaushommia! Käytä vaikka kahteen eri kätköön tai pidä toinen varalla.</p>
<p><strong>Etupuoli:</strong> nimimerkkisi (tai logosi) isona, FTF-merkintäpaikka ensimmäiselle löytäjälle ja kolme palstaa lokiviivoja — yhteensä noin 80 kirjausruutua per lehti:</p>
<div class="esimerkit">
  <figure><img src="esimerkki_lokipaperi.png" alt="Esimerkki lokipaperin etupuolesta"><figcaption>Lokipaperin etupuoli — lehti on 105 × 297 mm</figcaption></figure>
</div>
<p><strong>Takapuoli:</strong> ohjeteksti löytäjälle, paikka kätkön GC-koodille, QR-koodi geocaching.comiin ja kolme palstaa lisää lokiviivoja — kapasiteettia riittää pitkäikäiseen kätköön.</p>
<div class="esimerkit">
  <figure><img src="esimerkki_lokipaperi_taka.png" alt="Esimerkki lokipaperin takapuolesta"><figcaption>Lokipaperin takapuoli — ohjeet ja lisää lokiviivoja</figcaption></figure>
</div>
<p><strong>Näin käytät:</strong> taivuta tai rullaa lehti kätköpurkkiin sopivaksi — valmista. Tiukalle rullattuna lehti mahtuu jopa pet-purkkiin. Se sopii erityisen hyvin putkiloihin ja muihin pitkiin purkkeihin, joihin pikkuvihko ei mahdu.</p>`,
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
    tyyppi: ['vihko', 'lokipaperi', 'bisonloki', 'mikrovihko', 'bisonvihko', 'rullavihko', 'pakasterasiavihko', 'lahjakortti'].includes(t.tyyppi) ? t.tyyppi : 'vihko',
    nimimerkki: t.nimimerkki !== false,
    kansi: t.kansi !== false,
    piilossa: t.piilossa === true,
    summat: Array.isArray(t.summat) ? t.summat.map(Number).filter(x => x > 0) : null,
    sisaltoHtml: String(t.sisaltoHtml || ''),
    kuvat: Array.isArray(t.kuvat) && t.kuvat.length ? t.kuvat.map(String) : null,
  };
  // moniko A4-arkki yhta tilausyksikkoa kuluttaa — datana tuotteessa (admin-editori),
  // oletus tyyppikohtaisesti: pakasterasiavihko 2 (vihko = 2 A4), muut 1
  tulos.paperiArkit = Number(t.paperiArkit) > 0 ? Math.max(1, Math.round(Number(t.paperiArkit))) : (tulos.tyyppi === 'pakasterasiavihko' ? 2 : 1);
  // valmistuskustannus kuljetettava mukana — adminin kannattavuuslaskuri lukee normalisoidusta datasta (v1.95)
  if (Number(t.valmistusKustannus) > 0) tulos.valmistusKustannus = Number(t.valmistusKustannus);
  // vanhoissa Firestore-tallenteissa saattaa olla vanha kirjoitusmuoto "nitottu" — korjataan lennosta
  tulos.lyhytKuvaus = tulos.lyhytKuvaus.replace(/nitottu/g, 'nidottu');
  tulos.sisaltoHtml = tulos.sisaltoHtml.replace(/nitottu/g, 'nidottu');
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

/* --- Paperivarasto-apurit ---
   paperi.saldo: number = seurattu eräsaldo — puuttuu/null = ei seurata (esim. normaali toimistopaperi)
   saldo vähenee tilauksen yhteydessä (1 per kpl) ja palautuu peruutuksessa --- */

// onko paperi valittavissä kaupassa: ei piilossa eikä saldo nollassa
/* ennakkotilauspaperi (v1.78): jos paperilla on tulossaPvm (yyyy-mm-dd) tulevaisuudessa,
   se on tilattavissa ennakkoon — saldo on syötetty etukäteen tulevasta erästä.
   Palauttaa pvm:n jos tulossa, muuten null. Kun pvm ohittuu, paperi muuttuu
   automaattisesti tavalliseksi varastopaperiksi ilman ylläpitotoimia. */
export function paperiTulossaPvm(p) {
  if (!p || !p.tulossaPvm) return null;
  const tanaan = new Date().toLocaleDateString('sv-SE');
  return p.tulossaPvm > tanaan ? p.tulossaPvm : null;
}

export function paperiMyynnissa(p) {
  if (!p || p.piilossa) return false;
  if (typeof p.saldo === 'number' && p.saldo <= 0) return false;
  return true;
}

// saldon näyttöteksti kaupassa — null jos laatua ei seurata
// portaat: >50 Reilusti, 31-50 Alle 50, 21-30 Alle 30, 1-20 tarkka kpl-määrä
export function paperiSaldoTeksti(p) {
  if (!p) return null;
  const tulossa = paperiTulossaPvm(p);
  if (tulossa) return { teksti: 'Tulossa varastoon ' + miittiPvmSuomeksi(tulossa), luokka: 'tulossa', tulossaPvm: tulossa };
  if (typeof p.saldo !== 'number') return null;
  if (p.saldo > 50) return { teksti: 'Varastossa: reilusti', luokka: 'reilusti' };
  if (p.saldo > 30) return { teksti: 'Varastossa: alle 50', luokka: 'vahan' };
  if (p.saldo > 20) return { teksti: 'Varastossa: alle 30', luokka: 'vahan' };
  if (p.saldo > 0) return { teksti: 'Varastossa: ' + p.saldo + ' kpl', luokka: 'hyvin-vahan' };
  return { teksti: 'Loppu', luokka: 'loppu' };
}

/* ennakkotilaushuomio kuittiin/kassalle: jos joku tilauksen osista kayttaa
   tulossa-paperia, palauttaa selkean huomiotekstin viimeisimmalla tulossa-pavalla.
   null jos tilaus ei sisalla ennakkotilauspaperia. */
export function tilausTulossaHuomio(osat, paperit) {
  let viimeisin = null;
  (Array.isArray(osat) ? osat : []).forEach(osa => {
    const pn = osa && typeof osa.paperi === 'string' ? osa.paperi : null;
    if (!pn) return;
    const p = (Array.isArray(paperit) ? paperit : []).find(x => x && x.nimi === pn);
    const tp = paperiTulossaPvm(p);
    if (tp && (!viimeisin || tp > viimeisin)) viimeisin = tp;
  });
  if (!viimeisin) return null;
  return 'Tilaus sisältää paperia joka saapuu varastoon ' + miittiPvmSuomeksi(viimeisin)
    + ' — tilaus valmistetaan ja postitetaan paperin saavuttua.';
}

// laskee tilauksen kuluttamat varastomäärät per paperi — yksiköt ovat "vihkoa vastaavia"
// kappaleita, joten saldo syötetään adminissa samassa yksikössä.
// palauttaa { paperinNimi: kplMaara } — paperi on eräkohtainen (osa.paperi),
// vanhoissa tilauksissa tilauksen yhteinen (tilaus.paperi)
export function tilauksenPaperiKulut(tilaus) {
  const kulut = {};
  if (!tilaus) return kulut;
  const osat = Array.isArray(tilaus.osat) && tilaus.osat.length ? tilaus.osat : null;
  if (osat) {
    osat.forEach(osa => {
      const paperi = osa.paperi || tilaus.paperi;
      if (!paperi) return;
      const maara = Number(osa.maara) || osa.rivit.reduce((yht, r) => yht + (Number(r.maara) || 0), 0) || 0;
      if (maara) kulut[paperi] = (kulut[paperi] || 0) + maara * (Number(osa.paperiArkit) || tyyppiPaperiKulut(osa.tyyppi));
    });
  } else if (tilaus.paperi) {
    const maara = Number(tilaus.maara) || 0;
    if (maara) kulut[tilaus.paperi] = maara;
  }
  return kulut;
}

/* tilauksen paperikulut varastoId-avaimistettuna — varastoKulut-tositteen laskentaan (v1.91.8).
   varastoId on pysyva tunniste: paperilaadun uudelleennimeaminen ei enaa katkaise
   peruutuspalautuksia kuten nimipohjainen laskenta teki. paperit-parametrina
   asetusten paperit-lista (nimi -> varastoId -liitos). Palauttaa {varastoId: arkkia}. */
export function tilauksenVarastoKulut(tilaus, paperit) {
  const nimikulut = tilauksenPaperiKulut(tilaus);
  const tulos = {};
  Object.keys(nimikulut).forEach(nimi => {
    const paperi = (paperit || []).find(p => p.nimi === nimi && p.varastoId);
    if (!paperi) return; // seuraamaton laatu — ei saldotoimenpiteita kuten ennenkin
    tulos[paperi.varastoId] = (tulos[paperi.varastoId] || 0) + nimikulut[nimi];
  });
  return tulos;
}

/* monenko A4-arkin paperia yksi tilausyksikkö kuluttaa —
   pakasterasiavihko = 2 arkkia/vihko, muut tyypit 1 */
export function tyyppiPaperiKulut(tyyppi) {
  return tyyppi === 'pakasterasiavihko' ? 2 : 1;
}

/* tuotekohtainen arkki-kerroin — lukee paperiArkit-kentan (oletus tyyppista).
   KAYTA TATA aina kun tuote-olio on kasilla; tyyppiPaperiKulut vain varavarana. */
export function tuotePaperiKulut(tuote) {
  if (tuote && Number(tuote.paperiArkit) > 0) return Number(tuote.paperiArkit);
  return tyyppiPaperiKulut(tuote && tuote.tyyppi);
}

// osan paperin näyttönimi uusissa ja vanhoissa tilauksissa — null jos ei tietoa
export function osaPaperiNimi(osa, tilaus) {
  return (osa && osa.paperi) || (tilaus && tilaus.paperi) || null;
}

/* --- Logokannen piilotus kun logoKaytossa === false ---
   MIKÄÄN ei poistu pysyvästi — suodatus tapahtuu vain renderöinnissä,
   joten kun värillinen tulostus on taas mahdollinen, kytkin päälle adminissa palauttaa kaiken.
   Poistaa: logokansi-esimerkkikuvat, "tai omalla logollasi" -lausekkeet tuoteteksteissä */
export function suodataLogoSisalto(html, logoKaytossa) {
  if (logoKaytossa !== false) return String(html);
  return String(html)
    .replace(/<figure>\s*<img src="esimerkki_logokansi[^"]*"[^>]*>.*?<\/figure>/g, '')
    .replace(/ nimimerkilläsi tai omalla logollasi/g, ' nimimerkilläsi')
    .replace(/ \(tai logosi\)/g, '')
    .replace(/, logokansi voi pidentää aikaa hieman/g, '');
}

// suodata logokansi pois kuvien vuorottelusta kun logo ei ole käytössä
export function suodataLogoKuvat(kuvat, logoKaytossa) {
  if (logoKaytossa !== false) return kuvat;
  return (kuvat || []).filter(k => !String(k).includes('logokansi'));
}

/* --- Erän hintalaskenta ---
   era: {tunnus, maara, kansityyppi} — tuote: luettelosta, paperi: {lisahinta}, logoLisa asetuksista */
export function eraHinta(era, tuote, paperiLisaKpl, logoLisaKpl) {
  // lahjakortin summavariantti: asiakas valitsi kortin arvon tuotesivulla —
  // se on kappalehinta kokonaan (ei paperi-/logolisia paperittomalle tuotteelle)
  const perus = Number(era.summa) > 0 ? Number(era.summa) : (tuote ? tuote.hinta : 0);
  const logoL = era.kansityyppi === 'logo' ? (logoLisaKpl || 0) : 0;
  const yksilo = perus + (paperiLisaKpl || 0) + logoL;
  return { perus, paperiLisa: paperiLisaKpl || 0, logoLisa: logoL, yksilo, summa: Math.round(yksilo * era.maara * 100) / 100 };
}

export function eraRivitTeksti(era) {
  const nimet = (era.rivit || []).filter(r => r.nimimerkki);
  if (!nimet.length) {
    // nimimerkiton erä (lahjakortti tms.) — summa kertoo variantin, muuten pelkkä lukumäärä
    if (Number(era.summa) > 0) return `arvo ${EUR.format(era.summa)}`;
    return `${era.maara} kpl`;
  }
  return nimet.map(r => `${r.nimimerkki}${r.malli ? ' (' + r.malli + ')' : ''} ×${r.maara}`).join(', ');
}

/* toimitustavan selkokielinen nimi kuittiin ja sähköposteihin — raaka-arvo
   (postitus/nouto/tapaaminen/pdf) on asiakkaalle kryptinen erityisesti pdf:n osalta */
/* --- Nimimerkin fonttivalikoima (v1.55) ---
   perus = jarjestelmafontti (ei tiedostoa) — muut self-hostattuja woff2:ja fontit/-kansiossa.
   OFL-lisensoituja Google-fontteja, latin-ext subset (ä ö å mukana).
   tiedosto-polut ovat tilaussivu-suhteisia — generaattoripohjat kayttavat omaa upotettua listaansa. */
export const FONTTI_VALINNAT = [
  { id: 'perus', nimi: 'Perus', css: "'Arial Black', Arial, sans-serif", tiedosto: null, perhe: null },
  { id: 'kirjoituskone', nimi: 'Kirjoituskone', css: "'FonttiKirjoituskone', 'Courier New', monospace", tiedosto: 'fontit/special-elite.woff2', perhe: 'FonttiKirjoituskone' },
  { id: 'kasiala', nimi: 'Käsiala', css: "'FonttiKasiala', cursive", tiedosto: 'fontit/caveat-700.woff2', perhe: 'FonttiKasiala' },
  { id: 'tiivis', nimi: 'Tiivis', css: "'FonttiTiivis', 'Arial Narrow', sans-serif", tiedosto: 'fontit/oswald-600.woff2', perhe: 'FonttiTiivis' },
  { id: 'nayttava', nimi: 'Näyttävä', css: "'FonttiNayttava', 'Arial Black', sans-serif", tiedosto: 'fontit/bungee.woff2', perhe: 'FonttiNayttava' },
  { id: 'kaunokirjoitus', nimi: 'Kaunokirjoitus', css: "'FonttiKaunokirjoitus', cursive", tiedosto: 'fontit/dancing-script-700.woff2', perhe: 'FonttiKaunokirjoitus' },
  { id: 'tyylikas', nimi: 'Tyylikäs', css: "'FonttiTyylikas', Georgia, serif", tiedosto: 'fontit/playfair-display-700.woff2', perhe: 'FonttiTyylikas' },
  { id: 'sapluuna', nimi: 'Sapluuna', css: "'FonttiSapluuna', Impact, sans-serif", tiedosto: 'fontit/saira-stencil-one.woff2', perhe: 'FonttiSapluuna' },
];

export function fonttiValinta(id) {
  return FONTTI_VALINNAT.find(f => f.id === id) || FONTTI_VALINNAT[0];
}

/* @font-face-lohkot kaikille tiedostollisille fonteille — pohja osoitetaan sivukohtaisesti
   koska polku vaihtelee (kauppasivut 'fontit/...', generaattorit '../fontit/...') */
export function fonttiFontfaceCss() {
  return FONTTI_VALINNAT.filter(f => f.tiedosto).map(f =>
    `@font-face { font-family: '${f.perhe}'; src: url('${f.tiedosto}') format('woff2'); font-display: swap; }`
  ).join(' ');
}

export function toimitustapaTeksti(tt) {
  return { postitus: 'postitus pakettina', nouto: 'nouto sopimuksen mukaan', tapaaminen: 'luovutus tapaamisessa', pdf: 'PDF-tiedostona sähköpostitse' }[tt] || tt;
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
  return (osa.tuote === 'lokipaperi' || osa.tunnus === 'lokipaperi') ? 'Lokipaperi' : 'Pet-lokivihko';
}

/* --- Asetusten yhdistäminen Firestore-dokumentista — palauttaa täydennetyn olion --- */
export function yhdistaAsetukset(d, ASETUKSET) {
  const A = { ...ASETUKSET };
  if (d.email) A.email = d.email;
  if (typeof d.postikulut === 'number') A.postikulut = d.postikulut;
  if (d.tilinumeroIban) A.tilinumeroIban = d.tilinumeroIban;
  if (d.maksunsaaja) A.maksunsaaja = d.maksunsaaja;
  if (typeof d.mobilepayKaytossa === 'boolean') A.mobilepayKaytossa = d.mobilepayKaytossa;
  if (typeof d.kateinenSallittu === 'boolean') A.kateinenSallittu = d.kateinenSallittu;
  if (typeof d.postitusKaytossa === 'boolean') A.postitusKaytossa = d.postitusKaytossa;
  if (Array.isArray(d.alennuskoodit)) A.alennuskoodit = d.alennuskoodit.filter(k => k.koodi && k.prosentti > 0);
  if (Array.isArray(d.paperit)) A.paperit = d.paperit.filter(p => p && p.nimi);
  if (typeof d.logoLisahinta === 'number') A.logoLisahinta = d.logoLisahinta;
  if (typeof d.logoKaytossa === 'boolean') A.logoKaytossa = d.logoKaytossa;
  if (typeof d.kauppaAuki === 'boolean') A.kauppaAuki = d.kauppaAuki;
  if (typeof d.taukoViesti === 'string') A.taukoViesti = d.taukoViesti;
  if (typeof d.kampanjaPaalla === 'boolean') A.kampanjaPaalla = d.kampanjaPaalla;
  if (typeof d.kampanjaHtml === 'string') A.kampanjaHtml = d.kampanjaHtml;
  if (typeof d.emailjsServiceId === 'string') A.emailjsServiceId = d.emailjsServiceId;
  if (typeof d.emailjsTemplateId === 'string') A.emailjsTemplateId = d.emailjsTemplateId;
  if (typeof d.emailjsPublicKey === 'string') A.emailjsPublicKey = d.emailjsPublicKey;
  if (typeof d.lokipaperiHinta === 'number') A.lokipaperiHinta = d.lokipaperiHinta;
  if (d.mobilepayNumero) A.mobilepayNumero = d.mobilepayNumero;
  if (Array.isArray(d.hintaPorras) && d.hintaPorras.length && d.hintaPorras.every(p => p.min >= 1 && p.kplHinta >= 0)) {
    A.hintaPorras = [...d.hintaPorras].sort((a, b) => a.min - b.min);
  }
  if (Array.isArray(d.tuotteet)) A.tuotteet = normalisoiTuotteet(d.tuotteet);
  if (Array.isArray(d.miitit)) A.miitit = d.miitit.filter(m => m && m.nimi && m.pvm);
  return A;
}

/* ============ Sesonkibannerit ============
   Vuosikalenteri: kiinteät ikkunat + laskennalliset pyhäpäivät.
   Kuvat ovat bannerit/-kansiossa; oletus kauppa_banneri.jpg jos mikään ei osu. */

// pääsiäissunnuntai — Anonymous Gregorian -algoritmi
function paasiaissunnuntai(vuosi) {
  const a = vuosi % 19, b = Math.floor(vuosi / 100), c = vuosi % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const kk = Math.floor((h + l - 7 * m + 114) / 31);
  const pv = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(vuosi, kk - 1, pv);
}

// juhannuspäivä = lauantai välillä 20.–26.6.
function juhannuspaiva(vuosi) {
  for (let pv = 20; pv <= 26; pv++) {
    const d = new Date(vuosi, 5, pv);
    if (d.getDay() === 6) return d;
  }
  return new Date(vuosi, 5, 20);
}

// kiinteät ikkunat — muoto [alkuKkPv, loppuKkPv, tiedosto]; vuoden yli kiertävät tuetaan
const KAUSI_KALENTERI = [
  [1228,  103, 'mk_banneri_uusivuosi.jpg'],  // 28.12–3.1 (kiertää vuodenvaihteen)
  [ 104,  131, 'mk_banneri_revontulet.jpg'], // 4.1–31.1 kaamoksen revontulet
  [ 201,  315, 'mk_banneri_talvi.jpg'],      // 1.2–15.3 talvi
  [ 316,  531, 'mk_banneri_kevat.jpg'],      // 16.3–31.5 kevät
  [ 601,  815, 'mk_banneri_kesa.jpg'],       // 1.6–15.8 kesä
  [ 816,  831, 'mk_banneri_vesisade.jpg'],   // 16.8–31.8 elokuun sateet
  [ 901, 1015, 'mk_banneri_syksy.jpg'],      // 1.9–15.10 syksy
  [1016, 1027, 'mk_banneri_myrsky.jpg'],     // 16.10–27.10 myrskyä
  [1028, 1101, 'mk_banneri_halloween.jpg'],  // 28.10–1.11 halloween
  [1102, 1115, 'mk_banneri_sumu.jpg'],       // 2.11–15.11 sumua
  [1116, 1220, 'mk_banneri_yo.jpg'],         // 16.11–20.12 pimeää
  [1221, 1227, 'mk_banneri_joulu.jpg'],      // 21.12–27.12 joulu
];

export function kausibanneri(pvm = new Date()) {
  const vuosi = pvm.getFullYear();
  const tanan = (pvm.getMonth() + 1) * 100 + pvm.getDate();

  // laskennalliset pyhät ohittavat kiinteän kalenterin
  const paas = paasiaissunnuntai(vuosi);
  const paasAlku = new Date(paas); paasAlku.setDate(paas.getDate() - 7);   // viikko ennen
  const paasLoppu = new Date(paas); paasLoppu.setDate(paas.getDate() + 4); // +4 pv jälkeen
  if (pvm >= paasAlku && pvm <= paasLoppu) return 'bannerit/mk_banneri_paasiainen.jpg';

  const juh = juhannuspaiva(vuosi);
  const juhAlku = new Date(juh); juhAlku.setDate(juh.getDate() - 3);       // keskiviikosta
  const juhLoppu = new Date(juh); juhLoppu.setDate(juh.getDate() + 1);     // sunnuntaihin
  if (pvm >= juhAlku && pvm <= juhLoppu) return 'bannerit/mk_banneri_juhannus.jpg';

  for (const [alku, loppu, tiedosto] of KAUSI_KALENTERI) {
    const osuu = alku <= loppu
      ? (tanan >= alku && tanan <= loppu)
      : (tanan >= alku || tanan <= loppu);
    if (osuu) return 'bannerit/' + tiedosto;
  }
  return 'kauppa_banneri.jpg';
}

// asetetaan automaattisesti kaikille sivuille joilla on .kauppa-banneri img
if (typeof document !== 'undefined') {
  const aseta = () => {
    const img = document.querySelector('.kauppa-banneri img');
    if (img) img.src = kausibanneri();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', aseta);
  else aseta();
}

// versionumero elementteihin joissa on data-versio-attribuutti — näkyy kaupan footereissa
// ja adminin ylätunnisteessa. haetaan versiohistoria.json:ista joten se on aina tuorein
// julkaistu versio; epäonnistuminen jätetään hiljaa (versio ei ole toiminnan kannalta oleellinen)
if (typeof document !== 'undefined') {
  const asetaVersio = () => {
    const paikat = document.querySelectorAll('[data-versio]');
    if (!paikat.length) return;
    fetch('versiohistoria.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const v = Array.isArray(d) && d[0] && d[0].versio;
        if (v) paikat.forEach(el => { el.textContent = 'v' + v; });
      })
      .catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', asetaVersio);
  else asetaVersio();
}

/* --- Oma kävijälaskuri ---
   kirjoittaa kaynnit-kokoelmaan yhden dokumentin per sivulataus:
   { aika, sivu, lahde, istunto }. Tietoisesti minimaalista:
   ei ip-osoitetta, ei selaintietoja, ei evästeitä — istunto on
   satunnainen tunniste sessionStoragessa joka katoaa selaimen sulkeutuessa.
   fire-and-forget: virheet eivät näy asiakkaalle eivätkä kaada sivua.
   botit suodatetaan karkeasti ettei hakukonerobottien liikenne vääristä. */
export function kirjaaKaynti(sivu) {
  try {
    // opt-out: omistajan laitteet eivät vääristä lukuja — asetetaan kerran
    // avaamalla mika tahansa sivu osoitteella ?laskuri=pois (per selain/laite).
    // takaisin paalle: ?laskuri=paalle
    try {
      const prm = new URLSearchParams(location.search).get('laskuri');
      if (prm === 'pois') localStorage.setItem('kv-pois', '1');
      if (prm === 'paalle') localStorage.removeItem('kv-pois');
      if (localStorage.getItem('kv-pois')) return;
    } catch (e) { /* localStorage estetty — jatketaan normaalisti */ }
    if (/bot|crawl|spider|slurp|headless|lighthouse|preview/i.test(navigator.userAgent)) return;
    if (!sessionStorage.getItem('kv-istunto')) {
      sessionStorage.setItem('kv-istunto', 'i' + Math.random().toString(36).slice(2, 12));
    }
    const istunto = sessionStorage.getItem('kv-istunto');
    let lahde = 'suora';
    // Kampanjatunnisteet: ?qr=<tag> painotuotteiden QR-koodeissa, ?mainos=<tag> digitaalisissa
    // mainoslinkeissa (esim. miittikirja-sovellus) — molemmat voittavat referrin koska ne ovat
    // tarkempia ja apulinkkeja avatessa refereria ei valitu lainkaan. Tunniste siivotaan
    // osoiterivilta lukemisen jalkeen: jakolinkit eivat silloin vaarista tilastoja.
    try {
      const sp0 = new URLSearchParams(location.search);
      for (const [avain, etuliite] of [['qr', 'qr-'], ['mainos', 'mainos-']]) {
        const raaka = sp0.get(avain);
        if (!raaka) continue;
        const puhdas = raaka.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24);
        if (!puhdas) continue;
        lahde = etuliite + puhdas;
        try {
          sp0.delete('qr');
          sp0.delete('mainos');
          const q = sp0.toString();
          history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
        } catch (e) { /* osoitteen siivous ei ole pakollinen */ }
        break;
      }
    } catch (e) { /* URLSearchParams-virhe — jatketaan referrer-logiikkaan */ }
    // etusivun valittama alkuperainen lahde: index.html tallentaa oman referrerinsa
    // sessionStorageen ennen kauppaan ohjausta. kulutetaan aina (ettei vanhentunut arvo
    // kummittele myohempaan istuntoon), mutta ulkoinen suora referrer voittaa — se on
    // aina tarkempi tieto. valitys korvaa vain tyhjan tai sisaisen referrerin (v1.91.9)
    let refKandidaatti = document.referrer;
    try {
      const valitys = sessionStorage.getItem('kv-valitys-ref');
      if (valitys !== null) {
        sessionStorage.removeItem('kv-valitys-ref');
        let refOnSisainenTaiTyhja = !refKandidaatti;
        if (refKandidaatti) {
          try {
            const h0 = new URL(refKandidaatti).hostname.replace(/^www\./, '');
            refOnSisainenTaiTyhja = h0.includes('mikkogeokalevi.github.io') || h0.includes('lokivihkot.fi');
          } catch (e) { /* virheellinen — kohdellaan sisaisena */ }
        }
        if (refOnSisainenTaiTyhja) refKandidaatti = valitys;
      }
    } catch (e) { /* sessionStorage estetty — kaytetaan document.referrer kuten ennen */ }
    if (lahde === 'suora' && refKandidaatti) {
      try {
        let host = new URL(refKandidaatti).hostname.replace(/^www\./, '');
        // facebookin variantit yhteen — mobiili ja redirect-palvelut ovat samaa mainosliikennetta
        if (/(^|\.)facebook\.com$/.test(host)) host = 'facebook.com';
        lahde = (host.includes('mikkogeokalevi.github.io') || host.includes('lokivihkot.fi')) ? 'sisäinen' : host;
      } catch (e) { /* virheellinen referrer — jää suoraan */ }
    }
    // viive ja fire-and-forget — ei saa hidastaa sivun latautumista
    setTimeout(async () => {
      try {
        const db = await initFirebaseJaDb();
        if (!db) return;
        const { doc, updateDoc, setDoc, increment, arrayUnion, serverTimestamp } =
          await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
        // päiväkoonti: yksi dokumentti per päivä (kaynnit_pv/YYYY-MM-DD) pitää
        // luentakustannukset ~30 dokumentissa aina — ei tuhansissa per haku.
        // Kenttäpolut eivät salli . * [ ] ` merkkejä — saneerataan ja
        // alkuperäiset nimet säilyvät sivuNimet/lahdeNimet-karttoihin näyttöä varten.
        const sane = s => String(s).slice(0, 60).replace(/[./*[\]`]/g, '_');
        const nyt2 = new Date();
        const pvm = nyt2.getFullYear() + '-' + String(nyt2.getMonth() + 1).padStart(2, '0') + '-' + String(nyt2.getDate()).padStart(2, '0');
        const sivuS = String(sivu).slice(0, 30);
        const lahdeS = String(lahde).slice(0, 200);
        const paivitys = {
          pvm,
          yhteensa: increment(1),
          [`sivut.${sane(sivuS)}`]: increment(1),
          [`lahteet.${sane(lahdeS)}`]: increment(1),
          [`sivuNimet.${sane(sivuS)}`]: sivuS,
          [`lahdeNimet.${sane(lahdeS)}`]: lahdeS,
          istunnot: arrayUnion(istunto),
          viimeksi: serverTimestamp(),
        };
        const ref = doc(db, 'kaynnit_pv', pvm);
        try {
          await updateDoc(ref, paivitys);
        } catch (e) {
          // päivän ensimmäinen käynti — dokumenttia ei ole vielä
          await setDoc(ref, paivitys, { merge: true }).catch(() => {});
        }
      } catch (e) { /* hiljaa — laskuri ei ole koskaan asiakkaan ongelma */ }
    }, 300);
  } catch (e) { /* sessionStorage voi olla estetty — jätetään kirjaaamatta */ }
}

/* --- Kaupan avausportti ---
   ennen kaupan avaamista kauppa/tuote/kori-sivut ohjaavat takaisin etusivulle.
   avaus tapahtuu administa: asetukset/yleiset.kauppaAuki = true.
   epaonnistunut asetusten lataus = portti pysyy kiinni (turvallinen suunta).
   omistajan esikatselu: avaa mika tahansa kaupan sivu osoitteella ?esikatselu —
   lipun asettava sivu muistaa sen selaimen muistissa (localStorage) ja kauppa
   toimii sinulle normaalisti. poisto: ?esikatselu-ei */
export function kauppaPortti(ASETUKSET) {
  try {
    const prm = new URLSearchParams(location.search);
    if (prm.has('esikatselu')) localStorage.setItem('kv-esikatselu', '1');
    if (prm.has('esikatselu-ei')) localStorage.removeItem('kv-esikatselu');
    if (localStorage.getItem('kv-esikatselu')) return true;
  } catch (e) { /* muisti estetty — kohdellaan kuin ei lippua */ }
  if (ASETUKSET.kauppaAuki === true) return true;
  location.replace('index.html');
  return false;
}
