# Tilaussivun käyttöönotto — vaiheittaiset ohjeet

Sivu on valmis rakenteeltaan, mutta se vaatii neljä täyttöä ennen julkaisua.
Kaikki täytöt tehdään tiedoston `index.html` alussa olevaan **CONFIG-lohkoon**
(etsi tiedostosta kohta `ASETUKSET — TÄYTÄ NÄMÄ`).

Avaa `index.html` muokkausta varten esim. Muistiossa tai VS Codessa.

---

## 1. Perusasetukset (5 min)

Täytä CONFIG-lohkoon:

| Kenttä | Mitä laitat |
|---|---|
| `email` | sähköpostiosoitteesi, johon tilaukset tulevat |
| `mobilepayNumero` | MobilePay-numerosi |
| `tilinumeroIban` | pankkitilisi IBAN (esim. `FI12 3456 7890 1234 56`) |
| `maksunsaaja` | nimesi tilisiirron saajaksi |
| `postikulut` | **TARKISTA Postin hinnastosta** — vihko painaa vain muutaman gramman, mutta useamman vihkon tilaus voi mennä painavampaan kirjeluokkaan |
| `hintaPorras` | säädä halutessasi kpl-hintoja ja määräalennusrajoja |

## 2. Web3Forms — tilaukset sähköpostiisi (5 min)

1. Mene osoitteeseen **https://web3forms.com**
2. Syötä sähköpostiosoitteesi kenttään ja paina *Get Access Key* (ilmainen, ei tiliä tarvitse erikseen luoda)
3. Saat avaimen sähköpostiisi (muotoa `a1b2c3d4-xxxx-xxxx`)
4. Kopioi avain CONFIG-lohkon kohtaan `web3formsKey` lainausmerkkien sisään
5. Ensimmäinen tilaus vaatii vahvistusklikkauksen sähköpostissa — sen jälkeen viestit tulevat suoraan

## 3. Firebase — tilaukset tietokantaan (~15 min)

Tämä on pisin vaihe, mutta tehdään vain kerran. Selainohje:

1. Mene osoitteeseen **https://console.firebase.google.com** ja kirjaudu Google-tunnuksellasi
2. **Create project / Luo projekti** → nimeksi esim. `lokikirjat` → Google Analytics -kysemykseen voit vastata *ei* → luo
3. Vasemman reunan valikko: **Build → Firestore Database** → **Create database**
   - Valitse *Start in production mode*
   - Sijainniksi **europe-north1** (Hamina, Suomi)
4. **Rules**-välilehti: korvaa koko säännöstö alla olevalla ja paina *Publish*:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /tilaukset/{doc} {
      allow create: if true;       // kuka tahansa saa LUODA tilauksen
      allow read, update, delete: if false;  // mutta ei lukea tai muokata
    }
  }
}
```

5. Projektin asetukset (ratas-kuvake vasemmassa yläkulmassa → *Project settings*)
   - Vieritä alas kohtaan *Your apps* → paina **`</>`** (web)-kuvaketta
   - Rekisteröi sovellus nimellä esim. `lokikirjat-sivu` → saat koodinpätkän, jossa on `firebaseConfig`-lohko
   - Kopioi sen **kuusi arvoa** (apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId) CONFIG-lohkon `firebase`-kohtaan — kukin omaan lainausmerkkien sisäänsä

**Tilausten selaus:** näet tilaukset milloin tahansa samasta konsolista:
*Build → Firestore Database → tilaukset*-kokoelma. Sähköposti-ilmoitus on käytännössä se,
minkä perusteella toimit — kanta on varmuuskopio ja arkisto.

## 4. Julkaisu GitHub Pagesiin (~15 min)

Oletus: GitHub-käyttäjänimesi on `mikkogeokalevi` ja haluat sivun osoitteeseen
`https://mikkogeokalevi.github.io/lokikirjat/`.

1. Mene osoitteeseen **https://github.com/new** (kirjautuneena)
2. Repository name: **lokikirjat** → *Public* → *Create repository*
3. Repositorion sivulla: **uploading an existing file** -linkki
4. Vedä `tilaussivu`-kansion **sisältö** (3 tiedostoa: `index.html`, `esimerkki_logokansi.jpg`,
   `esimerkki_tekstikansi.png` — `OHJEET.md`:tä ei tarvita, mutta se ei haittaakaan)
5. *Commit changes*
6. Repositorion yläpalkki: **Settings → Pages** (vasen valikko)
   - *Source*: **Deploy from a branch**
   - *Branch*: **main** / **master**, kansio **/ (root)** → *Save*
7. Odota 1–3 minuuttia — sivu ilmestyy osoitteeseen **https://mikkogeokalevi.github.io/lokikirjat/**

Jatkossa muutokset (esim. hinnan korjaus): muokkaa `index.html` omalla koneella ja lataa se
repositorioon uudelleen samalla *Add file → Upload files* -toiminnolla — vanha korvautuu.

## 5. Testaus ennen mainostamista

1. Avaa sivu puhelimella JA tietokoneella
2. Tee **oikea testitilaus** omalla nimimerkilläsi
3. Tarkista: tuleeko sähköposti? näkyykö tilaus Firestore-konsolissa? näkyvätkö maksuohjeet oikein?
4. Jos jotain puuttuu, epäonnistunut lähetys näyttää varmuuden vuoksi mailto-linkin — eli tilaus ei katoa koskaan kokonaan

## Huomioita

- Sivu toimii jo ennen Firebase/Web3Forms-täyttöjäkin — silloin vain automaattilähetys ei onnistu
  ja asiakas näkee mailto-varavaihtoehdon. Täytä siis molemmat ennen julkaisua.
- Honeypot-kenttä suodattaa yksinkertaisimmat roskapostibotit automaattisesti.
- Firebase Spark-maksuohjelma on ilmainen eikä vaadi luottokorttia — lokivihkoliikenteen
  volyymilla pysytään vapaalla puolella reilusti.
