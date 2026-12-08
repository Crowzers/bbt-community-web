import { createSignal } from "solid-js";

import { oSinguraPiesa } from "../cont/tabara/redareUnica";
import { volumAuzit } from "../volumEgalat";

import {
  type AdresaRedare,
  ADRESA_MOARTA_MS,
  MARGINE_EXPIRARE_MS,
  adresaNoua,
  caleaFisierului,
  expiraCurand,
} from "./adresaPiesa";

/**
 * BBT: UN singur player de piese pentru tot hub-ul (7 dec 2026), ca în aplicație (`mobil/src/muzica/player.ts`) și ca pe site
 * (`website/src/components/player/PlayerProvider.tsx`, în layoutul rădăcină). Stă la nivel de modul, deci nu ține de nicio
 * pagină: muzica pornită în „Piesele mele”, în tabără sau în fila Piese cântă mai departe peste navigare și peste Back.
 * Bara mică de jos (`BaraMuzica.tsx`, montată în `Interface.tsx`) e butonul de oprit de pe orice pagină.
 *
 * Până pe 7 dec fiecare pagină își ținea `Audio`-ul ei și îl oprea în `onCleanup`, fiindcă hub-ul n-avea bară globală: Back
 * tăia piesa, iar hub-ul era singurul dintre site, aplicație și hub care făcea asta.
 *
 * Reguli păstrate:
 * - Coada, amestecarea, repetarea și „înapoi” sub 3 secunde = piesa de dinainte, ca la Spotify (`Piese.tsx`, 1 nov 2026).
 * - Volumul egalat (`volumEgalat.ts`): la `<audio>` ajunge volumul omului × factorul piesei, fără ridicare peste 1. Volumul
 *   omului e unul singur, ținut minte în `localStorage`; pe cardurile fără bară de volum e tot el.
 * - Un singur sunet odată (`redareUnica.ts`): elementul de aici e înscris acolo, ca vocalele, ascultarea din formularul de
 *   încărcare și piesa din mini-profil. Pornit unul, tac ceilalți. Sunetul apelurilor (LiveKit) nu e înscris și nu se atinge.
 */

export type PiesaRedata = {
  id: string;
  titlu: string;
  url: string;
  coperta?: string | null;
  /** Secunde, când se știe. */
  durata?: number | null;
  /** Sub titlu, în bară: tabăra sau challenge-ul. */
  sursa?: string | null;
  /** Autorii, deja scriși („Ana, Dutu”): pe ecranul blocat, ca artist. Lipsă (Piesele mele n-au autorii) = tabăra. */
  autori?: string | null;
  /** Volumul egalat (6 dec 2026): factorul 0,2-1 al piesei. Lipsă = 1 (admin vechi). */
  corectieVolum?: number | null;
  /**
   * Piesele în bucketul privat (8 dec 2026): `url` e o adresă semnată care ține cam o oră, `urlExpiraLa` spune când moare, iar
   * `biletRedare` (30 de zile) cere alta (`adresaPiesa.ts`). Lipsă = adresă publică veche, care nu expiră.
   */
  urlExpiraLa?: string | null;
  biletRedare?: string | null;
};

export type Repetare = "nu" | "tot" | "una";

/** Volumul rămâne de la o deschidere la alta. ⚠️ `localStorage` poate lipsi sau arunca: e doar o comoditate. */
const CHEIE_VOLUM = "bbt-volum-piese";
function volumSalvat() {
  try {
    const brut = localStorage.getItem(CHEIE_VOLUM);
    const v = Number(brut);
    return brut !== null && v >= 0 && v <= 1 ? v : 1;
  } catch {
    return 1;
  }
}

/** Sub atâtea secunde, „înapoi" duce la piesa de dinainte; peste, la începutul piesei. Ca la Spotify. */
const PRAG_INAPOI = 3;

const [curenta, setCurenta] = createSignal<PiesaRedata>();
const [canta, setCanta] = createSignal(false);
const [seIncarca, setSeIncarca] = createSignal(false);
const [pozitie, setPozitie] = createSignal(0);
const [lungime, setLungime] = createSignal(0);
const [aPicat, setAPicat] = createSignal(false);
// ⚠️ `volum` e volumul OMULUI, cel de pe bară și din `localStorage`; la `<audio>` ajunge înmulțit cu factorul piesei
// curente (`volumAuzit`). Bara nu arată niciodată corecția.
const [volum, setVolum] = createSignal(volumSalvat());
const [mut, setMut] = createSignal(false);
const [coada, setCoada] = createSignal<PiesaRedata[]>([]);
/** Ordinea de ascultare cu amestecarea pornită. Lista de pe ecran rămâne `coada`. */
const [amestecate, setAmestecate] = createSignal<PiesaRedata[]>();
const [repeta, setRepeta] = createSignal<Repetare>("nu");

export const muzica = {
  curenta,
  canta,
  seIncarca,
  pozitie,
  lungime,
  aPicat,
  volum,
  mut,
  amestecat: () => !!amestecate(),
  repeta,
};

const ordine = () => amestecate() ?? coada();
const loc = () => ordine().findIndex((p) => p.id === curenta()?.id);

/** Ordine nouă, cu piesa curentă prima: amestecarea nu întrerupe ce asculți. */
function amesteca(piese: PiesaRedata[], prima?: PiesaRedata) {
  const rest = piese.filter((p) => p.id !== prima?.id);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return prima ? [prima, ...rest] : rest;
}

let audio: HTMLAudioElement | undefined;

/* Telefonul blocat (7 dec 2026), ca pe site din 6 dec (`PlayerProvider.tsx`, userul: „nu pot să ascult piesele cu telefonul
   blocat”, pe Safari pe iPhone). Hub-ul are și el sunete care nu sunt muzică (vocalele, sunetele de notificare, apelurile), iar
   Safari ghicește singur felul paginii („auto”): ca sunet de fundal, o taie la blocare. Îi spunem, la fiecare pornire a unei
   piese, că e muzică. Abia la pornire, nu la încărcarea hub-ului: „playback” oprește muzica altor aplicații, iar cine doar
   citește mesajele nu trebuie să rămână fără Spotify. `navigator.audioSession` există doar în Safari 16.4+; în rest, nimic. */
function cereRedareInFundal() {
  const sesiune = (navigator as Navigator & { audioSession?: { type: string } })
    .audioSession;
  if (sesiune && sesiune.type !== "playback") {
    try {
      sesiune.type = "playback";
    } catch {
      // Safari vechi: rămâne pe „auto”.
    }
  }
}

const areMediaSession = () =>
  typeof navigator !== "undefined" && "mediaSession" in navigator;

/* Bara de progres de pe ecranul blocat. Sistemul o desenează din durată + poziție + viteză și o avansează singur, deci o
   trimitem doar când se schimbă ceva (pornire, pauză, sărit, durata aflată), nu la fiecare `timeupdate`.
   ⚠️ Cu durata necunoscută (`NaN`, `Infinity`) sau poziția peste durată, `setPositionState` aruncă: le sărim. */
function trimitePozitia(a: HTMLAudioElement) {
  if (!areMediaSession() || !navigator.mediaSession.setPositionState) return;
  const d = a.duration;
  if (!Number.isFinite(d) || d <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: d,
      position: Math.min(a.currentTime, d),
      playbackRate: a.playbackRate || 1,
    });
  } catch {
    // Poziție nevalidă pentru o clipă (schimbarea piesei): următorul eveniment o trimite corect.
  }
}

/** Titlul, autorii și coperta pe ecranul blocat (și în controalele de media ale sistemului, pe calculator). */
function trimiteDatelePiesei(p: PiesaRedata | undefined) {
  if (!areMediaSession()) return;
  if (!p) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
    return;
  }
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: p.titlu,
      artist: p.autori || p.sursa || "Bean Bag Theory",
      album: p.sursa || "Bean Bag Theory",
      artwork: p.coperta ? [{ src: p.coperta }] : [],
    });
  } catch {
    // `MediaMetadata` lipsă sau coperta respinsă: piesa cântă oricum, doar fără date pe ecranul blocat.
  }
}

/** Butoanele de pe ecranul blocat. Puse o singură dată, la primul `Audio`: trimit la aceleași funcții ca bara de jos. */
function puneButoaneleSistemului() {
  if (!areMediaSession()) return;
  const pune = (actiune: MediaSessionAction, f: MediaSessionActionHandler) => {
    try {
      navigator.mediaSession.setActionHandler(actiune, f);
    } catch {
      // Browserul nu știe acțiunea (de ex. „seekto” pe unele versiuni): rămâne fără butonul ăla.
    }
  };
  pune("play", () => {
    const p = curenta();
    if (p) porneste(p);
  });
  pune("pause", () => pauza());
  pune("nexttrack", () => inainte());
  pune("previoustrack", () => inapoi());
  pune("seekbackward", () => sari(Math.max(0, (audio?.currentTime ?? 0) - 10)));
  pune("seekforward", () => sari((audio?.currentTime ?? 0) + 10));
  pune("seekto", (d) => {
    if (typeof d.seekTime === "number") sari(d.seekTime);
  });
}

/* Adresa care expiră (8 dec 2026, piesele în bucketul privat), ca pe site (`PlayerProvider.tsx`). Adresa unei piese ține cam
   o oră, deci playerul cere singur alta:
   1. la pornirea unei piese a cărei adresă a murit deja (pagina deschisă de ore);
   2. din timp, pentru piesa URMĂTOARE, la fiecare pornire: pe iPhone-ul blocat trecerea la următoarea trebuie să găsească
      adresa bună pe loc, fără drum la server între piese;
   3. la reluarea după o pauză lungă și la eroarea `<audio>`: o dată, de la aceeași secundă, și cântă mai departe dacă cânta.
   Adresele noi stau aici, pe id: listele de pe pagini țin obiectele lor, cu adresa de la încărcarea paginii. */
const adreseNoi = new Map<string, AdresaRedare>();
const cereriAdresa = new Map<string, Promise<AdresaRedare | null>>();
const ultimaReimprospatare = new Map<string, number>();
/** Când moare adresa încărcată acum în `<audio>` (null = publică, nu moare). */
let expiraIncarcata: string | null = null;
/** Ce a cerut omul ultima dată: pe o eroare de rețea unele browsere nu trec `paused` pe adevărat. */
let vreaSaCante = false;

const expiraLa = (x: { urlExpiraLa?: string | null }) =>
  x.urlExpiraLa ? new Date(x.urlExpiraLa).getTime() : Infinity;

/** Piesa cu cea mai proaspătă adresă știută: a ei sau una cerută între timp. */
function cuAdresaLaZi(p: PiesaRedata): PiesaRedata {
  const n = adreseNoi.get(p.id);
  // Doar pentru același fișier: o adresă cerută înainte de „Modifică piesa” ar fi adus înapoi MP3-ul vechi.
  if (!n || caleaFisierului(n.url) !== caleaFisierului(p.url)) return p;
  return expiraLa(n) > expiraLa(p) ? { ...p, ...n } : p;
}

/** Cere adresa nouă și o ține minte. O singură cerere pe piesă în același timp. Nu atinge `<audio>`. */
function improspateaza(p: PiesaRedata) {
  const inCurs = cereriAdresa.get(p.id);
  if (inCurs) return inCurs;
  const cerere = adresaNoua(p.id, p.biletRedare).then((n) => {
    cereriAdresa.delete(p.id);
    if (n) adreseNoi.set(p.id, n);
    return n;
  });
  cereriAdresa.set(p.id, cerere);
  return cerere;
}

/**
 * Piesa curentă trece pe o adresă nouă, de la secunda unde era. `false` = n-a primit adresă sau a mai încercat în ultimul
 * minut: o eroare care se repetă imediat e a fișierului, nu a adresei, iar fără prag playerul ar bate la server în buclă.
 */
async function reiaPeAdresaNoua(cantaDupa: boolean): Promise<boolean> {
  const p = curenta();
  const a = audio;
  if (!a || !p?.biletRedare) return false;
  const acum = Date.now();
  if (acum - (ultimaReimprospatare.get(p.id) ?? 0) < 60_000) return false;
  ultimaReimprospatare.set(p.id, acum);
  const pozitieVeche = a.currentTime;
  const n = await improspateaza(p);
  if (!n) return false;
  if (curenta()?.id !== p.id) return true; // omul a trecut între timp la alta: ea are adresa ei
  a.src = n.url;
  a.dataset.url = n.url;
  expiraIncarcata = n.urlExpiraLa;
  // Înainte de metadate, `currentTime` devine poziția de pornire (așa cere standardul), deci se poate scrie acum.
  if (pozitieVeche > 0) {
    a.currentTime = pozitieVeche;
    setPozitie(pozitieVeche);
  }
  setCurenta({ ...p, ...n });
  if (cantaDupa) {
    cereRedareInFundal();
    setSeIncarca(true);
    a.play().catch(() => setSeIncarca(false));
  }
  return true;
}

/** Adresa piesei care urmează, cerută din timp dacă ar muri până se termină cea de acum. */
function pregatesteUrmatoarea() {
  const p = curenta();
  const urm =
    ordine()[loc() + 1] ?? (repeta() === "tot" ? ordine()[0] : undefined);
  if (!p || !urm || urm.id === p.id) return;
  const a = audio;
  const ramasMs =
    Math.max(0, (a?.duration || p.durata || 600) - (a?.currentTime ?? 0)) *
    1000;
  const u = cuAdresaLaZi(urm);
  if (expiraCurand(u, MARGINE_EXPIRARE_MS + ramasMs)) void improspateaza(u);
}

/** Elementul se face la prima piesă pornită: până atunci hub-ul n-are niciun `Audio` de piese. */
function audioul() {
  if (audio) return audio;
  const a = new Audio();
  // Fără preîncărcare: piesa se trage doar când pornește.
  a.preload = "none";
  a.onplay = () => {
    vreaSaCante = true;
    setCanta(true);
    if (areMediaSession()) navigator.mediaSession.playbackState = "playing";
    trimitePozitia(a);
    pregatesteUrmatoarea();
  };
  a.onpause = () => {
    vreaSaCante = false;
    setCanta(false);
    if (areMediaSession() && curenta())
      navigator.mediaSession.playbackState = "paused";
    trimitePozitia(a);
  };
  a.onplaying = () => setSeIncarca(false);
  a.onwaiting = () => setSeIncarca(true);
  a.ontimeupdate = () => setPozitie(a.currentTime);
  a.onloadedmetadata = () => {
    if (Number.isFinite(a.duration)) setLungime(a.duration);
    trimitePozitia(a);
  };
  a.ondurationchange = () => trimitePozitia(a);
  a.onseeked = () => trimitePozitia(a);
  a.onerror = () => {
    if (!curenta()) return;
    const arata = () => {
      setSeIncarca(false);
      setAPicat(true);
    };
    // Întâi o adresă nouă (cea veche a expirat, cel mai des după o pauză lungă), abia apoi eroarea. Doar pe erorile de rețea
    // și de sursă (2, 4: R2 dă 403 pe o adresă expirată); un fișier stricat (3) n-are ce câștiga dintr-o adresă nouă.
    const cod = a.error?.code;
    if (cod !== 2 && cod !== 4) return arata();
    void reiaPeAdresaNoua(vreaSaCante || !a.paused).then((ok) => {
      if (!ok) arata();
    });
  };
  a.onended = () => {
    vreaSaCante = false;
    if (repeta() === "una") {
      a.currentTime = 0;
      void a.play();
      return;
    }
    const urmatoarea = ordine()[loc() + 1];
    if (urmatoarea) return porneste(urmatoarea);
    if (repeta() === "tot" && ordine()[0]) return porneste(ordine()[0]);
    a.currentTime = 0;
    setPozitie(0);
  };
  oSinguraPiesa(a);
  puneButoaneleSistemului();
  return (audio = a);
}

/**
 * Pornește piesa (sau o reia de unde a rămas, dacă e cea încărcată). `lista` = piesele de pe ecranul de unde a pornit, în
 * ordinea lor: din ea vine „următoarea”. Fără listă, coada rămâne cea de dinainte.
 */
export function porneste(piesa: PiesaRedata, lista?: PiesaRedata[]) {
  if (lista) {
    setCoada(lista);
    if (amestecate()) setAmestecate(amesteca(lista, piesa));
  }
  const p = cuAdresaLaZi(piesa);
  const a = audioul();
  setAPicat(false);
  // Și fișierul: piesa cu MP3-ul înlocuit („Modifică piesa”) are același id, dar altă cale. ⚠️ Calea, NU adresa întreagă
  // (8 dec 2026): adresa semnată se schimbă la fiecare cerere, iar compararea ei întregi ar fi luat piesa de la capăt la
  // fiecare play după pauză.
  const altFisier =
    curenta()?.id !== p.id ||
    caleaFisierului(a.dataset.url) !== caleaFisierului(p.url);
  // Și când e aceeași piesă: obiectul nou poate aduce alt titlu sau altă copertă (piesa modificată între timp).
  setCurenta(p);
  trimiteDatelePiesei(p);
  if (altFisier) {
    setPozitie(0);
    setLungime(p.durata ?? 0);
    // Adresa moartă (pagina deschisă de ore): întâi una nouă, apoi piesa. Cea de dinainte tace cât așteptăm.
    if (p.biletRedare && expiraCurand(p, ADRESA_MOARTA_MS)) {
      a.pause();
      setSeIncarca(true);
      void improspateaza(p).then((n) => {
        if (curenta()?.id !== p.id) return; // omul a trecut între timp la alta
        incarcaSiCanta(a, n ? { ...p, ...n } : p);
      });
      return;
    }
    incarcaSiCanta(a, p);
    return;
  }
  // Aceeași piesă, reluată după o pauză lungă: adresa din `<audio>` a murit, deci de la aceeași secundă pe una nouă.
  if (a.paused && expiraCurand({ urlExpiraLa: expiraIncarcata }, 0)) {
    setSeIncarca(true);
    void reiaPeAdresaNoua(true).then((ok) => {
      if (!ok) a.play().catch(() => setSeIncarca(false));
    });
    return;
  }
  cereRedareInFundal();
  setSeIncarca(true);
  a.play().catch(() => setSeIncarca(false));
}

/** Piesa nouă în `<audio>`, apoi play. Toate schimbările de piesă, inclusiv trecerea singură la următoarea, trec pe aici. */
function incarcaSiCanta(a: HTMLAudioElement, p: PiesaRedata) {
  a.src = p.url;
  a.dataset.url = p.url;
  expiraIncarcata = p.urlExpiraLa ?? null;
  // Piesă nouă, factor nou: volumul omului rămâne, se schimbă doar cât de tare iese piesa asta.
  a.volume = volumAuzit(volum(), p.corectieVolum);
  setCurenta(p);
  cereRedareInFundal();
  setSeIncarca(true);
  a.play().catch(() => setSeIncarca(false));
}

/** Apăsarea pe o piesă dintr-o listă: cea care cântă se pune pe pauză, oricare alta pornește. */
export function apasa(p: PiesaRedata, lista?: PiesaRedata[]) {
  if (curenta()?.id === p.id && canta()) pauza();
  else porneste(p, lista);
}

export function pauza() {
  audio?.pause();
}

/** Play / pauză pe piesa din bară. */
export function comuta() {
  const p = curenta();
  if (!p) return;
  if (canta()) pauza();
  else porneste(p);
}

export function inainte() {
  const urmatoarea = ordine()[loc() + 1] ?? ordine()[0];
  if (urmatoarea) porneste(urmatoarea);
}

export function inapoi() {
  const precedenta = ordine()[loc() - 1];
  if (!audio) return;
  if (audio.currentTime > PRAG_INAPOI || !precedenta) {
    audio.currentTime = 0;
    setPozitie(0);
  } else porneste(precedenta);
}

export function sari(secunde: number) {
  if (!audio) return;
  audio.currentTime = secunde;
  setPozitie(audio.currentTime);
}

export function comutaAmestecarea() {
  setAmestecate(amestecate() ? undefined : amesteca(coada(), curenta()));
}

export function comutaRepetarea() {
  const urmatoarea: Record<Repetare, Repetare> = {
    nu: "tot",
    tot: "una",
    una: "nu",
  };
  setRepeta((r) => urmatoarea[r]);
}

/** „Ascultă tot”: lista de la capăt, reamestecată dacă amestecarea e pornită. */
export function ascultaTot(lista: PiesaRedata[]) {
  setCoada(lista);
  if (amestecate()) setAmestecate(amesteca(lista));
  if (ordine()[0]) porneste(ordine()[0]);
}

export function schimbaVolumul(v: number) {
  if (audio) {
    audio.volume = volumAuzit(v, curenta()?.corectieVolum);
    audio.muted = false;
  }
  setVolum(v);
  setMut(false);
  try {
    localStorage.setItem(CHEIE_VOLUM, String(v));
  } catch {
    // Doar o comoditate: volumul merge și fără să fie ținut minte.
  }
}

export function comutaSunetul() {
  if (audio) audio.muted = !mut();
  setMut(!mut());
}

/** Pune piesa pe pauză dacă cântă (o înregistrare de vocal pornește). Piesa rămâne în bară. */
export function opresteMuzica() {
  if (audio && !audio.paused) audio.pause();
}

/** X-ul din bară: oprește tot și scoate bara. */
export function inchideMuzica() {
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    delete audio.dataset.url;
    audio.load();
  }
  expiraIncarcata = null;
  setCurenta(undefined);
  trimiteDatelePiesei(undefined);
  setCanta(false);
  setSeIncarca(false);
  setPozitie(0);
  setLungime(0);
  setAPicat(false);
  setCoada([]);
  setAmestecate(undefined);
}
