import {
  For,
  JSX,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";

import { QRCodeSVG } from "solid-qr-code";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { BBT_ADMIN_URL, BBT_SITE_URL } from "../../config";
import { cerereCont, raspunsCont } from "../../tokenBbt";
import { useSesiune } from "../date";
import { Buton, C, Eticheta2 } from "../ui";

import { DecupajPatrat, butonMic, originalUsor } from "./DecupajPatrat";
import { oSinguraPiesa } from "./redareUnica";

/**
 * BBT: „Încarcă piesa sesiunii” (22 nov 2026), deschis din cardul sesiunii, cu sesiunea fixă. Comportamentul e al site-ului
 * (`website/src/app/[limba]/my-camp/[id]/IncarcaPiesaSesiunii.tsx`) și al aplicației (`mobil/src/cont/FoaieUrcaPiesa.tsx`);
 * codul e scris aici de la zero. Design: `admin/docs/plans/2026-11-22-piesa-sesiunii-artwork-design.md`.
 *
 * - Artwork obligatoriu (D1), DOAR de pe telefon (4 dec 2026, userul: „să nu poată încărca din PC”, apoi „din galeria
 *   telefonului da, nu pe calculator”). Pe calculator: doar codul QR spre pagina de pe telefon a SITE-ului (D6), iar poza
 *   apare aici live din SSE (D8). Pe telefon: camera sau galeria telefonului, fără QR (omul e deja pe telefon). ⚠️ Fără
 *   „Din calculator”: pe calculator nu există deloc câmp de fișier; și cel de cameră ar fi deschis acolo alegerea de
 *   fișiere, fiindcă browserul ignoră `capture`.
 * - Piesa se trage într-o zonă (userul) și se poate asculta înainte de trimitere (D11); restul pieselor din pagină tac cât
 *   asculți (`redareUnica.ts`).
 * - Autorii: cei din sesiune și producătorul executiv sunt trecuți deja (D4); ceilalți se caută după numele de scenă (D5).
 */

export interface OmTabara {
  id: string;
  numeComplet: string;
  numeAfisat?: string | null;
  avatarUrl?: string | null;
  /** Unde duce apăsarea pe om (25 nov 2026, `lib/omCard.ts` din admin): profilul scurt din Community, altfel site-ul. */
  stoatUserId?: string | null;
  username?: string | null;
}

/**
 * Coperta aleasă: decupată pe telefon (fișier) sau venită prin QR (ciorna, cu tokenul ei pentru trimitere).
 * `original` = poza întreagă, micșorată, pentru „Reîncadrează” (6 dec 2026); `null` dacă nu s-a putut citi.
 * `reincadrare` = alt pătrat din poza de acum a piesei, nu o poză nouă (din „Modifică piesa”).
 */
type Artwork =
  | {
      tip: "fisier";
      blob: Blob;
      previzualizare: string;
      original?: Blob | null;
      reincadrare?: boolean;
    }
  | { tip: "ciorna"; url: string; token: string };

const MAX_MP3 = 15 * 1024 * 1024;

/** „Telefon” = ecran tactil fără mouse, nu lățimea ferestrei: un laptop îngust tot are nevoie de QR, o tabletă cu mouse la fel. */
const ePeTelefon = () =>
  window.matchMedia("(pointer: coarse) and (hover: none)").matches;

/** Numele de scenă, dacă omul și-a pus unul. Așa îl știu ceilalți în studio. */
export const numeScena = (o: OmTabara) => o.numeAfisat?.trim() || o.numeComplet;
export const faraDiacritice = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const initiale = (s: string) => {
  const p = s.trim().split(/\s+/);
  return (p.length > 1 ? p[0][0] + p[1][0] : s.slice(0, 2)).toUpperCase();
};
// Culorile deschise ale hub-ului, alese după id: omul are aceeași bulină peste tot în formular.
const CULORI = [
  C.galben,
  C.verdeDeschis,
  C.roz,
  C.galbenDeschis,
  C.lilaDeschis,
  C.portocaliuDeschis,
];
const culoare = (id: string) =>
  CULORI[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % CULORI.length];
const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Undă din piesa reală (vârfurile pe 90 de bucăți). Dacă browserul n-o poate decoda, bare egale: ascultarea merge oricum. */
async function undaDinFisier(f: File, n = 90): Promise<number[]> {
  try {
    const ctx = new AudioContext();
    const buf = await ctx.decodeAudioData(await f.arrayBuffer());
    const date = buf.getChannelData(0);
    const pas = Math.floor(date.length / n);
    const varfuri = Array.from({ length: n }, (_, k) => {
      let max = 0;
      for (let j = k * pas; j < (k + 1) * pas; j += 64)
        max = Math.max(max, Math.abs(date[j]));
      return max;
    });
    void ctx.close();
    const m = Math.max(...varfuri, 0.01);
    return varfuri.map((v) => v / m);
  } catch {
    return Array.from({ length: n }, () => 0.5);
  }
}

export function Bulina(props: { om: OmTabara; eu?: boolean }) {
  return (
    <Show
      when={props.om.avatarUrl}
      fallback={
        <span
          style={{
            width: "26px",
            height: "26px",
            "border-radius": "50%",
            display: "flex",
            "align-items": "center",
            "justify-content": "center",
            "flex-shrink": 0,
            background: culoare(props.om.id),
            color: C.negru,
            // Doar majuscule, deci 12 e voie.
            "font-size": "12px",
            "font-weight": 700,
          }}
        >
          {props.eu ? "TU" : initiale(numeScena(props.om))}
        </span>
      }
    >
      <img
        src={props.om.avatarUrl!}
        alt=""
        style={{
          width: "26px",
          height: "26px",
          "border-radius": "50%",
          "object-fit": "cover",
          "flex-shrink": 0,
        }}
      />
    </Show>
  );
}

/** Titlul unei părți a formularului, cu „OBLIGATORIU” în roșu unde e cazul. */
function TitluParte(props: { children: JSX.Element; obligatoriu?: boolean }) {
  return (
    <Eticheta2>
      {props.children}
      <Show when={props.obligatoriu}>
        <span style={{ color: C.rosu, "margin-left": "8px" }}>obligatoriu</span>
      </Show>
    </Eticheta2>
  );
}

const CUTIE: JSX.CSSProperties = {
  "border-radius": "20px",
  background: C.fundal,
  padding: "16px",
};
const CUTIE_GOALA: JSX.CSSProperties = {
  ...CUTIE,
  border: `2px dashed ${C.slab}`,
};
export const CAMP: JSX.CSSProperties = {
  width: "100%",
  height: "48px",
  padding: "0 16px",
  "box-sizing": "border-box",
  "border-radius": "14px",
  border: `1px solid ${C.linie}`,
  background: C.fundal,
  color: C.text,
  outline: "none",
  "font-family": "inherit",
  // 16, nu mai puțin: sub 16 Safari pe iOS mărește pagina la fiecare câmp atins.
  "font-size": "16px",
};

/**
 * Alegerea autorilor unei piese de sesiune: producătorii executivi ca bife (când sunt mai mulți), restul ca pastile cu ×,
 * plus căutarea după numele de scenă. Scoasă din formularul de încărcare pe 6 dec 2026, când „Modifică piesa” a primit și
 * autorii (userul: „asemenea și autorii, să-i modifice, să mai adauge”): aceeași alegere la încărcare și la modificare, ca pe
 * site (`my-camp/[id]/AutoriPiesa.tsx`) și în aplicație (`AlegeAutori`).
 *
 * - `fix`: omul care nu se poate scoate. La încărcare cel care încarcă („Tu”), la modificare cel care a urcat piesa: serverul
 *   îl ține autor oricum (`contributoriPermisi`), deci un × la el ar fi mințit.
 * - `cunoscuti`: autorii de acum ai piesei, ca să aibă nume și când nu mai sunt în listele taberei (un artist invitat pus de
 *   admin, un om care între timp nu mai apare printre înscriși).
 * - Regulile (cine poate fi autor, cine trece doar cu numele) sunt pe server; aici doar îi arătăm cu eticheta lor.
 */
function AlegeAutori(props: {
  colegiSesiune: OmTabara[];
  producatori: OmTabara[];
  oameniTabara: OmTabara[];
  echipaBBT?: OmTabara[];
  cunoscuti?: OmTabara[];
  euId: string;
  fix: string;
  alesi: string[];
  laAlesi: (f: (a: string[]) => string[]) => void;
  text?: string;
}) {
  const toti = createMemo(() => {
    const m = new Map<string, OmTabara>();
    for (const o of [
      ...props.oameniTabara,
      ...props.colegiSesiune,
      ...props.producatori,
      ...(props.echipaBBT ?? []),
      ...(props.cunoscuti ?? []),
    ])
      if (!m.has(o.id)) m.set(o.id, o);
    return m;
  });
  // Doar cei care altfel n-ar putea fi autori: cine e și coleg plătit sau din sesiune rămâne autor întreg, fără eticheta asta.
  const doarNume = createMemo(() => {
    const autoriIntregi = new Set(
      [...props.oameniTabara, ...props.colegiSesiune, ...props.producatori].map(
        (o) => o.id,
      ),
    );
    return new Set(
      (props.echipaBBT ?? [])
        .filter((o) => !autoriIntregi.has(o.id))
        .map((o) => o.id),
    );
  });
  const dinSesiune = createMemo(
    () =>
      new Set([
        ...props.colegiSesiune.map((c) => c.id),
        ...props.producatori.map((p) => p.id),
      ]),
  );
  // Mai mulți executivi (4 dec 2026, userul: „se selectează la upload per piesă care din produceri au participat”): stau
  // deoparte, ca bife NEBIFATE, și omul alege care au lucrat la piesa asta. Cu unul singur rămâne ca înainte, trecut
  // automat (D4). Cel fix nu apare printre bife: e oricum autor. Ca pe site și în aplicație.
  const deBifat = createMemo(() =>
    props.producatori.length > 1
      ? props.producatori.filter((p) => p.id !== props.fix)
      : [],
  );
  const bifabili = createMemo(() => new Set(deBifat().map((p) => p.id)));
  const [cautare, setCautare] = createSignal("");
  const [lista, setLista] = createSignal(false);
  const gasiti = createMemo(() => {
    const q = faraDiacritice(cautare().trim());
    if (!q) return [];
    return [...toti().values()]
      .filter((o) => o.id !== props.fix)
      .filter(
        (o) =>
          faraDiacritice(numeScena(o)).includes(q) ||
          faraDiacritice(o.numeComplet).includes(q),
      )
      .slice(0, 8);
  });

  function comutaAutor(id: string) {
    if (id === props.fix) return;
    props.laAlesi((a) =>
      a.includes(id) ? a.filter((x) => x !== id) : [...a, id],
    );
  }

  return (
    <>
      {/* ── Producătorii executivi, când sunt mai mulți: se bifează doar cei care au lucrat la piesă (4 dec 2026). */}
      <Show when={deBifat().length > 0}>
        <div>
          <TitluParte>
            Care producători executivi au lucrat la piesă?
          </TitluParte>
          <div style={{ display: "flex", "flex-wrap": "wrap", gap: "6px" }}>
            <For each={deBifat()}>
              {(om) => {
                const bifat = () => props.alesi.includes(om.id);
                return (
                  <button
                    type="button"
                    aria-pressed={bifat()}
                    onClick={() => comutaAutor(om.id)}
                    style={{
                      display: "inline-flex",
                      "align-items": "center",
                      gap: "8px",
                      padding: "2px 12px 2px 2px",
                      "border-radius": "999px",
                      border: `2px solid ${bifat() ? C.lilaDeschis : C.linie}`,
                      background: bifat() ? C.lilaDeschis : "transparent",
                      color: bifat() ? C.negru : C.text,
                      "font-size": "14px",
                      "font-weight": 600,
                      "font-family": "inherit",
                      cursor: "pointer",
                    }}
                  >
                    <Bulina om={om} />
                    {numeScena(om)}
                    <Show when={bifat()}>
                      <Symbol size={14}>check</Symbol>
                    </Show>
                  </button>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      {/* ── Autorii */}
      <div>
        <TitluParte>Cine a lucrat la piesă</TitluParte>
        <div
          style={{
            display: "flex",
            "flex-wrap": "wrap",
            gap: "6px",
            "margin-bottom": "10px",
          }}
        >
          <For each={props.alesi.filter((id) => !bifabili().has(id))}>
            {(id) => {
              const om = () => toti().get(id);
              const eu = id === props.euId;
              const blocat = id === props.fix;
              return (
                <Show when={om()}>
                  {(o) => (
                    <span
                      style={{
                        display: "inline-flex",
                        "align-items": "center",
                        gap: "8px",
                        padding: blocat
                          ? "4px 12px 4px 4px"
                          : "4px 6px 4px 4px",
                        "border-radius": "999px",
                        background: blocat ? C.fundal : C.lilaDeschis,
                        color: C.negru,
                        "font-size": "14px",
                        "font-weight": 600,
                      }}
                    >
                      <Bulina om={o()} eu={eu} />
                      {eu ? "Tu" : numeScena(o())}
                      <Show when={!eu && !dinSesiune().has(id)}>
                        <span style={{ color: C.stins, "font-weight": 400 }}>
                          {doarNume().has(id)
                            ? "echipa BBT"
                            : "a trecut pe acolo"}
                        </span>
                      </Show>
                      <Show when={!blocat}>
                        <button
                          type="button"
                          onClick={() => comutaAutor(id)}
                          aria-label={`Scoate-l pe ${numeScena(o())}`}
                          style={{
                            width: "24px",
                            height: "24px",
                            "border-radius": "50%",
                            border: 0,
                            background: "rgba(10,10,11,0.1)",
                            color: C.negru,
                            display: "flex",
                            "align-items": "center",
                            "justify-content": "center",
                            cursor: "pointer",
                            padding: 0,
                          }}
                        >
                          <Symbol size={14}>close</Symbol>
                        </button>
                      </Show>
                    </span>
                  )}
                </Show>
              );
            }}
          </For>
        </div>
        <div style={{ position: "relative" }}>
          <span
            style={{
              position: "absolute",
              left: "14px",
              top: "50%",
              transform: "translateY(-50%)",
              color: C.stins,
              display: "flex",
              "pointer-events": "none",
            }}
          >
            <Symbol size={18}>search</Symbol>
          </span>
          <input
            type="text"
            value={cautare()}
            onInput={(e) => {
              setCautare(e.currentTarget.value);
              setLista(true);
            }}
            onFocus={() => setLista(true)}
            onBlur={() => setLista(false)}
            placeholder="A mai trecut cineva? Caută după numele de scenă"
            autocomplete="off"
            style={{ ...CAMP, "padding-left": "42px" }}
          />
          <Show when={lista() && cautare().trim()}>
            <div
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: "54px",
                "z-index": 10,
                padding: "6px",
                "border-radius": "16px",
                background: C.fundal,
                "box-shadow": "0 10px 30px rgba(0,0,0,0.12)",
                "max-height": "256px",
                overflow: "auto",
              }}
            >
              <Show
                when={gasiti().length}
                fallback={
                  <p
                    style={{
                      margin: 0,
                      padding: "12px",
                      color: C.stins,
                      "font-size": "14px",
                    }}
                  >
                    Nimeni din tabără cu numele ăsta.
                  </p>
                }
              >
                <For each={gasiti()}>
                  {(o) => (
                    <button
                      type="button"
                      // `mousedown`, nu `click`: altfel `blur` de pe câmp închidea lista înainte să ajungă click-ul.
                      onMouseDown={(e) => {
                        e.preventDefault();
                        comutaAutor(o.id);
                        setCautare("");
                      }}
                      style={{
                        width: "100%",
                        display: "flex",
                        "align-items": "center",
                        gap: "10px",
                        padding: "8px 10px",
                        border: 0,
                        "border-radius": "12px",
                        background: "transparent",
                        "text-align": "left",
                        "font-family": "inherit",
                        cursor: "pointer",
                      }}
                    >
                      <Bulina om={o} />
                      <span style={{ "min-width": 0, flex: 1 }}>
                        <span
                          style={{
                            display: "block",
                            color: C.text,
                            "font-size": "16px",
                            "font-weight": 600,
                            overflow: "hidden",
                            "text-overflow": "ellipsis",
                            "white-space": "nowrap",
                          }}
                        >
                          {numeScena(o)}
                        </span>
                        <Show when={numeScena(o) !== o.numeComplet}>
                          <span
                            style={{
                              display: "block",
                              color: C.stins,
                              "font-size": "14px",
                              overflow: "hidden",
                              "text-overflow": "ellipsis",
                              "white-space": "nowrap",
                            }}
                          >
                            {o.numeComplet}
                          </span>
                        </Show>
                      </span>
                      <Show when={props.alesi.includes(o.id)}>
                        <span
                          style={{
                            color: C.stins,
                            "font-size": "14px",
                            "font-weight": 600,
                          }}
                        >
                          Adăugat
                        </span>
                      </Show>
                      <Show
                        when={
                          !props.alesi.includes(o.id) && doarNume().has(o.id)
                        }
                      >
                        <span
                          style={{
                            color: C.stins,
                            "font-size": "14px",
                            "flex-shrink": 0,
                          }}
                        >
                          echipa BBT
                        </span>
                      </Show>
                    </button>
                  )}
                </For>
              </Show>
            </div>
          </Show>
        </div>
        <Show when={props.text}>
          <p style={{ margin: "8px 0 0", color: C.stins, "font-size": "14px" }}>
            {props.text}
          </p>
        </Show>
      </div>
    </>
  );
}

export function IncarcaPiesaSesiunii(props: {
  campId: string;
  /**
   * `titlu` vine gata din cardul sesiunii: „Sesiunea N · Studio X”, iar la o sesiune extra (6 dec 2026) numele ei sau
   * „Sesiune extra”, fiindcă n-are număr în orar și nici studio de arătat. Ca pe site.
   */
  sesiune: { id: string; titlu: string };
  colegiSesiune: OmTabara[];
  /** Producătorii executivi ai sesiunii (listă din 4 dec 2026). */
  producatori: OmTabara[];
  oameniTabara: OmTabara[];
  /** Echipa BBT (4 dec 2026, userul: „doar numele”): se caută și se bifează, dar serverul o trece pe piesă doar cu numele
   *  (`crediteEchipa`), fără profil, scor sau Big Banger. Ca pe site și în aplicație. */
  echipaBBT?: OmTabara[];
  euId: string;
  laIncarcat: () => void;
  laInchide: () => void;
}) {
  const sesiune = useSesiune();

  const [titlu, setTitlu] = createSignal("");
  const [eroare, setEroare] = createSignal("");
  const [trimite, setTrimite] = createSignal(false);

  // ── Artwork (zona e `ZonaArtwork`, comună cu „Modifică piesa”)
  const peTelefon = ePeTelefon();
  const [artwork, setArtwork] = createSignal<Artwork | null>(null);

  // ── Piesa (zona de tras și ascultat e `ZonaMp3`, comună cu înlocuirea fișierului)
  const [mp3, setMp3] = createSignal<File | null>(null);
  const [durata, setDurata] = createSignal(0);

  // ── Autorii (alegerea e în `AlegeAutori`, comună cu „Modifică piesa”)
  // Omul curent e mereu printre autori; colegii și producătorul se pot scoate. Citiți o dată, la deschidere: o recitire a
  // sesiunilor cât formularul e deschis n-ar trebui să pună înapoi pe cine omul a scos cu ×.
  const [alesi, setAlesi] = createSignal<string[]>(
    untrack(() =>
      [
        props.euId,
        ...props.colegiSesiune.map((c) => c.id),
        ...(props.producatori.length === 1 ? [props.producatori[0].id] : []),
      ].filter((v, i, a) => v && a.indexOf(v) === i),
    ),
  );
  // „Pe profil” (30 nov 2026, userul, varianta B), ca pe site: pornit implicit, ca piesa să rămână amintire pe profiluri.
  const [peProfil, setPeProfil] = createSignal(true);
  const cuBifeExecutivi = () =>
    props.producatori.length > 1 &&
    props.producatori.some((p) => p.id !== props.euId);

  // ── Trimiterea
  const lipsesc = createMemo(
    () =>
      [
        !artwork() && "artwork-ul",
        !mp3() && "piesa",
        !titlu().trim() && "titlul",
      ].filter(Boolean) as string[],
  );

  async function incarca() {
    const f = mp3();
    const a = artwork();
    if (lipsesc().length || !f || !a || trimite()) return;
    setTrimite(true);
    setEroare("");
    try {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("title", titlu().trim());
      fd.append("sessionId", props.sesiune.id);
      if (durata()) fd.append("duration", String(Math.round(durata())));
      fd.append("contributorIds", JSON.stringify(alesi()));
      fd.append("peProfil", peProfil() ? "1" : "0");
      if (a.tip === "ciorna") fd.append("artworkToken", a.token);
      else {
        fd.append(
          "cover",
          new File([a.blob], "artwork.jpg", { type: "image/jpeg" }),
        );
        // Poza întreagă, pentru „Reîncadrează” mai târziu (6 dec 2026). Opțională: serverul merge și fără ea.
        if (a.original)
          fd.append(
            "coverOriginal",
            new File([a.original], "original.jpg", { type: "image/jpeg" }),
          );
      }
      await cerereCont(
        sesiune(),
        `/api/public/camps/${props.campId}/playlist`,
        { method: "POST", body: fd },
      );
      props.laIncarcat();
    } catch (err) {
      // Serverul trimite motivul în română în `error` (ex. „Artwork-ul trebuie să fie pătrat”); restul e rețeaua.
      setEroare(
        err instanceof Error &&
          err.message &&
          err.message !== "Cererea n-a mers." &&
          err.name !== "TypeError"
          ? err.message
          : "Piesa n-a urcat. Încearcă din nou.",
      );
    } finally {
      setTrimite(false);
    }
  }

  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "18px",
        "margin-top": "6px",
        "padding-top": "16px",
        "border-top": `1px solid ${C.linie}`,
      }}
    >
      <div style={{ display: "flex", "flex-direction": "column", gap: "8px" }}>
        <p
          style={{
            margin: 0,
            color: C.text,
            "font-size": "20px",
            "font-weight": 700,
          }}
        >
          Încarcă piesa sesiunii
        </p>
        {/* Sesiunea e fixă: piesa e a sesiunii din care s-a deschis formularul (D2). */}
        <span
          style={{
            "align-self": "flex-start",
            padding: "5px 12px",
            "border-radius": "999px",
            background: C.fundal,
            color: C.text,
            "font-size": "14px",
            "font-weight": 600,
          }}
        >
          {props.sesiune.titlu}
        </span>
      </div>

      {/* ── Artwork */}
      <div>
        <TitluParte obligatoriu>Artwork</TitluParte>
        <ZonaArtwork
          sesiuneId={props.sesiune.id}
          peTelefon={peTelefon}
          artwork={artwork()}
          laArtwork={setArtwork}
          laEroare={setEroare}
        />
      </div>

      {/* ── Titlu */}
      <label style={{ display: "block" }}>
        <TitluParte>Titlu</TitluParte>
        <input
          type="text"
          value={titlu()}
          onInput={(e) => setTitlu(e.currentTarget.value)}
          placeholder="ex. Deep House de dimineață"
          maxLength={160}
          style={CAMP}
        />
      </label>

      {/* ── Piesa */}
      <div>
        <TitluParte obligatoriu>Piesa</TitluParte>
        <ZonaMp3
          mp3={mp3()}
          laAlege={(f) => {
            setMp3(f);
            if (!titlu())
              setTitlu(
                f.name
                  .replace(/\.mp3$/i, "")
                  .replace(/[-_]+/g, " ")
                  .trim(),
              );
          }}
          laDurata={setDurata}
          laEroare={setEroare}
          peTelefon={peTelefon}
          opreste={trimite()}
        />
      </div>

      <AlegeAutori
        colegiSesiune={props.colegiSesiune}
        producatori={props.producatori}
        oameniTabara={props.oameniTabara}
        echipaBBT={props.echipaBBT}
        euId={props.euId}
        fix={props.euId}
        alesi={alesi()}
        laAlesi={setAlesi}
        text={
          cuBifeExecutivi()
            ? "Colegii din sesiune sunt trecuți deja. Scoate-l pe cine n-a lucrat la piesa asta."
            : "Colegii din sesiune și producătorul sunt trecuți deja. Scoate-l pe cine n-a lucrat la piesa asta."
        }
      />

      {/* Pe profil: comutator pornit implicit, chiar deasupra butonului (varianta B, ca pe site și în aplicație). */}
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "14px",
          background: C.fundal,
          "border-radius": "16px",
          padding: "14px 16px",
        }}
      >
        <div style={{ "min-width": 0 }}>
          <p
            style={{
              margin: 0,
              color: C.text,
              "font-size": "16px",
              "font-weight": 600,
            }}
          >
            Pe profilul tău
          </p>
          <p style={{ margin: "2px 0 0", color: C.stins, "font-size": "14px" }}>
            După tabără, piesa rămâne pe profilul tău, ca amintire. Ceilalți autori
            aleg fiecare pentru profilul lui, din Piesele mele.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={peProfil()}
          aria-label="Pe profilul tău"
          onClick={() => setPeProfil((v) => !v)}
          style={{
            position: "relative",
            width: "48px",
            height: "28px",
            "flex-shrink": 0,
            "border-radius": "999px",
            border: 0,
            cursor: "pointer",
            background: peProfil() ? C.negru : "#BBBBBB",
            transition: "background 120ms",
          }}
        >
          <span
            style={{
              position: "absolute",
              top: "3px",
              left: peProfil() ? "23px" : "3px",
              width: "22px",
              height: "22px",
              "border-radius": "50%",
              background: "#FFFFFF",
              transition: "left 120ms",
            }}
          />
        </button>
      </div>

      <Show when={eroare()}>
        <p style={{ margin: 0, color: C.rosu, "font-size": "14px" }}>
          {eroare()}
        </p>
      </Show>

      <div
        style={{
          display: "flex",
          "flex-wrap": "wrap",
          "align-items": "center",
          gap: "8px",
        }}
      >
        <Buton
          piele="roz"
          onClick={incarca}
          dezactivat={lipsesc().length > 0 || trimite()}
        >
          {trimite() ? "Se încarcă…" : "Încarcă piesa"}
        </Buton>
        <Buton piele="alb" onClick={() => props.laInchide()}>
          Anulează
        </Buton>
        <Show when={lipsesc().length}>
          <span style={{ color: C.stins, "font-size": "14px" }}>
            Mai lipsește {lipsesc().join(" și ")}.
          </span>
        </Show>
      </div>
    </div>
  );
}

/**
 * Zona copertei piesei. Scoasă din „Încarcă piesa sesiunii” pe 6 dec 2026, când a apărut și schimbarea copertei în
 * „Modifică piesa” (userul: „nu se poate înlocui artworkul dacă l-au pus greșit prima dată?”), ca amândouă să aibă aceeași
 * regulă și să nu ajungă două zone care arată la fel și se poartă diferit. Ca pe site (`my-camp/[id]/ZonaArtwork.tsx`).
 *
 * Artwork DOAR de pe telefon (4 dec 2026, userul: „să nu poată încărca din PC”, apoi „din galeria telefonului da, nu pe
 * calculator”):
 * - Pe calculator: doar codul QR spre pagina de pe telefon a SITE-ului (D6), iar poza apare aici live din SSE (D8). ⚠️ Fără
 *   „Din calculator”: pe calculator nu există deloc câmp de fișier; și cel de cameră ar fi deschis acolo alegerea de
 *   fișiere, fiindcă browserul ignoră `capture`.
 * - Pe telefon: camera sau galeria telefonului, fără QR (omul e deja pe telefon).
 *
 * Ciorna se cere la montarea zonei: în „Modifică piesa” zona apare doar după „Schimbă coperta”, deci deschiderea panoului
 * nu face ciorne pe server degeaba.
 */
function ZonaArtwork(props: {
  sesiuneId: string;
  peTelefon: boolean;
  artwork: Artwork | null;
  laArtwork: (a: Artwork | null) => void;
  laEroare: (mesaj: string) => void;
}) {
  const sesiune = useSesiune();
  // Poza de pe telefon ștearsă cu „Șterge poza”. ⚠️ Fluxul retrimite poza deja venită la fiecare reconectare: fără asta, o
  // copertă ștearsă reapărea singură la prima sughițare a netului. Fiecare poză urcată are altă adresă (UUID pe R2).
  let ciornaStearsa: string | null = null;
  const [deDecupat, setDeDecupat] = createSignal<File | null>(null);
  const [token, setToken] = createSignal<string | null>(null);
  const [qrExpirat, setQrExpirat] = createSignal(false);
  const [qrEsuat, setQrEsuat] = createSignal(false);
  let inputCamera: HTMLInputElement | undefined;
  let inputGalerie: HTMLInputElement | undefined;

  // Ciorna + codul QR, doar pe calculator. Una nouă la fiecare deschidere a zonei: una veche poate avea deja poza altei
  // piese (ruta ciornei din admin). „Cod nou” o cere din nou: fără imaginea de pe calculator (4 dec 2026), un cod expirat
  // sau picat altfel ar fi cerut închis și redeschis formularul.
  let activ = true;
  let ceasExpirare: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => {
    activ = false;
    clearTimeout(ceasExpirare);
  });
  function cereCod() {
    clearTimeout(ceasExpirare);
    setToken(null);
    setQrExpirat(false);
    setQrEsuat(false);
    cerereCont<{ token: string; expiresAt: string }>(
      sesiune(),
      `/api/public/sessions/${props.sesiuneId}/artwork`,
      { method: "POST" },
    ).then(
      (d) => {
        if (!activ) return;
        setToken(d.token);
        const ramas = new Date(d.expiresAt).getTime() - Date.now();
        ceasExpirare = setTimeout(
          () => activ && setQrExpirat(true),
          Math.max(0, ramas),
        );
      },
      () => activ && setQrEsuat(true),
    );
  }
  onMount(() => {
    if (!props.peTelefon) cereCod();
  });

  // Pagina de pe telefon e pe SITE, nu în hub: acolo omul ajunge fără login, doar cu tokenul (D6). Fără prefix de limbă:
  // româna e implicită, iar telefonul poate fi în orice limbă.
  const linkTelefon = () =>
    token() ? `${BBT_SITE_URL}/artwork/${token()}` : null;

  // Live: când telefonul a urcat poza, codul QR e înlocuit de ea. Fluxul trimite și poza deja ajunsă, la reconectare.
  createEffect(
    on(token, (t) => {
      if (!t) return;
      const es = new EventSource(
        `${BBT_ADMIN_URL}/api/public/artwork/${t}/stream`,
      );
      es.onmessage = (e) => {
        try {
          const { url } = JSON.parse(e.data as string) as { url?: string };
          if (url && url !== ciornaStearsa)
            props.laArtwork({ tip: "ciorna", url, token: t });
        } catch {
          // ping sau mesaj stricat: ignorăm
        }
      };
      onCleanup(() => es.close());
    }),
  );

  // Previzualizarea locală se eliberează când poza se schimbă sau zona se închide.
  createEffect(
    on(
      () => props.artwork,
      (a) => {
        if (a?.tip === "fisier")
          onCleanup(() => URL.revokeObjectURL(a.previzualizare));
      },
    ),
  );

  function stergePoza() {
    const a = props.artwork;
    if (a?.tip === "ciorna") ciornaStearsa = a.url;
    props.laArtwork(null);
  }

  function alegePoza(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      props.laEroare("Alege o imagine.");
      return;
    }
    props.laEroare("");
    setDeDecupat(f);
  }

  /**
   * Pătratul ales în decupaj, cu poza întreagă micșorată lângă el, pentru „Reîncadrează” mai târziu (6 dec 2026). Dacă
   * între timp omul a renunțat la poza asta, n-o mai punem.
   */
  async function puneDecupat(f: File, blob: Blob) {
    const original = await originalUsor(f);
    if (untrack(deDecupat) !== f) return;
    props.laArtwork({
      tip: "fisier",
      blob,
      previzualizare: URL.createObjectURL(blob),
      original,
    });
    setDeDecupat(null);
  }

  const imagineArtwork = () => {
    const a = props.artwork;
    return a ? (a.tip === "fisier" ? a.previzualizare : a.url) : null;
  };

  return (
    <>
      <Switch>
        <Match when={deDecupat()} keyed>
          {(f) => (
            <div style={CUTIE}>
              <DecupajPatrat
                fisier={f}
                textRenunt={props.peTelefon ? "Refă poza" : undefined}
                laRenunt={() => setDeDecupat(null)}
                laGata={(blob) => void puneDecupat(f, blob)}
              />
            </div>
          )}
        </Match>
        <Match when={imagineArtwork()}>
          {(img) => (
            <div
              style={{
                ...CUTIE,
                display: "flex",
                "align-items": "center",
                gap: "16px",
                "flex-wrap": "wrap",
              }}
            >
              <img
                src={img()}
                alt=""
                style={{
                  width: "140px",
                  height: "140px",
                  "border-radius": "14px",
                  "object-fit": "cover",
                  "flex-shrink": 0,
                }}
              />
              <div
                style={{
                  display: "flex",
                  "flex-direction": "column",
                  gap: "8px",
                  "align-items": "flex-start",
                }}
              >
                {/* Starea scrisă ca text, nu ca pastilă lângă butoane (regula din 23 nov 2026). */}
                <Show when={props.artwork?.tip === "ciorna"}>
                  <span
                    style={{
                      display: "inline-flex",
                      "align-items": "center",
                      gap: "8px",
                      color: C.text,
                      "font-size": "14px",
                      "font-weight": 600,
                    }}
                  >
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        "border-radius": "50%",
                        background: C.verdeBara,
                        "flex-shrink": 0,
                      }}
                    />
                    A venit de pe telefon
                  </span>
                </Show>
                <div
                  style={{ display: "flex", gap: "8px", "flex-wrap": "wrap" }}
                >
                  {/* „Schimbă” pe telefon deschide câmpul FĂRĂ `capture`: iPhone și Android oferă singure camera și
                      galeria. Trei butoane nu încăpeau lângă poză la 375 px. */}
                  <Show when={props.peTelefon}>
                    <button
                      type="button"
                      onClick={() => inputGalerie?.click()}
                      style={butonMic("alb")}
                    >
                      Schimbă
                    </button>
                  </Show>
                  {/* „Șterge poza” (4 dec 2026, userul). Pe calculator duce înapoi la codul QR, deci ține și locul lui
                      „Fă alta cu telefonul”: două butoane cu același efect ar fi pus omul să ghicească diferența. */}
                  <button
                    type="button"
                    onClick={stergePoza}
                    style={butonMic("alb")}
                  >
                    Șterge poza
                  </button>
                </div>
              </div>
            </div>
          )}
        </Match>
        <Match when={props.peTelefon}>
          <div
            style={{ display: "flex", "align-items": "center", gap: "12px" }}
          >
            <div
              style={{
                ...CUTIE_GOALA,
                width: "96px",
                height: "96px",
                padding: 0,
                "box-sizing": "border-box",
                display: "flex",
                "align-items": "center",
                "justify-content": "center",
                "flex-shrink": 0,
                color: C.text,
              }}
            >
              <Symbol size={28}>photo_camera</Symbol>
            </div>
            <div
              style={{
                display: "flex",
                "flex-direction": "column",
                gap: "8px",
                flex: 1,
              }}
            >
              <button
                type="button"
                onClick={() => inputCamera?.click()}
                style={{ ...butonMic("roz"), width: "100%" }}
              >
                Fă o poză
              </button>
              <button
                type="button"
                onClick={() => inputGalerie?.click()}
                style={{ ...butonMic("alb"), width: "100%" }}
              >
                Alege din galerie
              </button>
            </div>
          </div>
        </Match>
        <Match when={!props.peTelefon}>
          <div
            style={{
              ...CUTIE_GOALA,
              display: "flex",
              "align-items": "center",
              gap: "20px",
              "flex-wrap": "wrap",
            }}
          >
            <div
              style={{
                width: "180px",
                height: "180px",
                padding: "8px",
                "box-sizing": "border-box",
                "border-radius": "14px",
                background: "#FFFFFF",
                border: `1px solid ${C.linie}`,
                display: "flex",
                "align-items": "center",
                "justify-content": "center",
                "flex-shrink": 0,
              }}
            >
              <Switch
                fallback={
                  <span
                    style={{
                      color: C.stins,
                      "font-size": "14px",
                      "text-align": "center",
                    }}
                  >
                    Se pregătește codul…
                  </span>
                }
              >
                <Match when={qrExpirat()}>
                  <span
                    style={{
                      display: "flex",
                      "flex-direction": "column",
                      "align-items": "center",
                      gap: "8px",
                      color: C.stins,
                      "font-size": "14px",
                      "text-align": "center",
                    }}
                  >
                    Codul a expirat.
                    <button
                      type="button"
                      onClick={cereCod}
                      style={butonMic("negru")}
                    >
                      Cod nou
                    </button>
                  </span>
                </Match>
                <Match when={qrEsuat()}>
                  <span
                    style={{
                      display: "flex",
                      "flex-direction": "column",
                      "align-items": "center",
                      gap: "8px",
                      color: C.stins,
                      "font-size": "14px",
                      "text-align": "center",
                    }}
                  >
                    Codul nu s-a putut face.
                    <button
                      type="button"
                      onClick={cereCod}
                      style={butonMic("negru")}
                    >
                      Cod nou
                    </button>
                  </span>
                </Match>
                <Match when={linkTelefon()}>
                  {(link) => (
                    <QRCodeSVG
                      value={link()}
                      level="medium"
                      width={162}
                      height={162}
                      backgroundColor="white"
                      foregroundColor="black"
                      backgroundAlpha={1}
                      foregroundAlpha={1}
                    />
                  )}
                </Match>
              </Switch>
            </div>
            <div
              style={{
                display: "flex",
                "flex-direction": "column",
                gap: "10px",
                "align-items": "flex-start",
                "min-width": 0,
                flex: "1 1 220px",
              }}
            >
              <span
                style={{
                  color: C.text,
                  "font-size": "20px",
                  "font-weight": 700,
                }}
              >
                Fă artwork-ul cu telefonul
              </span>
              <span style={{ color: C.stins, "font-size": "16px" }}>
                Deschide camera, îndreaptă-o spre cod și fă o poză. O vezi aici
                imediat.
              </span>
              <Show when={!qrExpirat() && !qrEsuat()}>
                <span
                  style={{
                    display: "inline-flex",
                    "align-items": "center",
                    gap: "8px",
                    color: C.stins,
                    "font-size": "14px",
                    "font-weight": 600,
                  }}
                >
                  <span
                    style={{
                      width: "8px",
                      height: "8px",
                      "border-radius": "50%",
                      background: C.verdeBara,
                    }}
                  />
                  Așteptăm poza
                </span>
              </Show>
            </div>
          </div>
        </Match>
      </Switch>
      <Show when={props.peTelefon}>
        <input
          ref={inputCamera}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            alegePoza(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
        <input
          ref={inputGalerie}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            alegePoza(e.currentTarget.files?.[0]);
            e.currentTarget.value = "";
          }}
        />
      </Show>
    </>
  );
}

/**
 * Zona în care se trage MP3-ul și se ascultă înainte de trimitere (D11). Stă în „Încarcă piesa sesiunii” și în „Înlocuiește
 * fișierul” (26 nov 2026): scoasă de aici ca cele două să nu ajungă două zone care arată la fel și se poartă diferit.
 * `opreste` pune pauză la trimitere, ca piesa să nu cânte peste încărcare.
 */
function ZonaMp3(props: {
  mp3: File | null;
  laAlege: (f: File) => void;
  laDurata: (secunde: number) => void;
  laEroare: (mesaj: string) => void;
  peTelefon: boolean;
  opreste?: boolean;
}) {
  const [trage, setTrage] = createSignal(false);
  const [unda, setUnda] = createSignal<number[]>([]);
  const [durata, setDurata] = createSignal(0);
  const [pozitie, setPozitie] = createSignal(0);
  const [canta, setCanta] = createSignal(false);
  let audio: HTMLAudioElement | null = null;
  let inputMp3: HTMLInputElement | undefined;

  function puneMp3(f: File | undefined) {
    if (!f) return;
    if (f.type !== "audio/mpeg" && !f.name.toLowerCase().endsWith(".mp3")) {
      props.laEroare("Doar fișiere MP3.");
      return;
    }
    if (f.size > MAX_MP3) {
      props.laEroare("Fișierul e prea mare (maxim 15 MB).");
      return;
    }
    props.laEroare("");
    audio?.pause();
    setCanta(false);
    setPozitie(0);
    setDurata(0);
    setUnda([]);
    props.laAlege(f);
    // Unda vine după decodare: dacă între timp s-a ales alt fișier, nu-i punem unda celui vechi.
    void undaDinFisier(f).then(
      (u) => untrack(() => props.mp3) === f && setUnda(u),
    );
  }

  // Ascultarea din panou: fișierul din memorie, nu urcă nicăieri până la trimitere.
  createEffect(
    on(
      () => props.mp3,
      (f) => {
        if (!f) return;
        const url = URL.createObjectURL(f);
        const a = new Audio(url);
        a.onloadedmetadata = () => {
          const d = Number.isFinite(a.duration) ? a.duration : 0;
          setDurata(d);
          props.laDurata(d);
        };
        a.ontimeupdate = () => setPozitie(a.currentTime);
        a.onended = () => setCanta(false);
        a.onpause = () => setCanta(false);
        a.onplay = () => setCanta(true);
        // Două piese deodată nu se aud: pornită aici, le oprește pe celelalte din pagină; pornită alta, tace asta (D11).
        const scoate = oSinguraPiesa(a);
        audio = a;
        onCleanup(() => {
          a.pause();
          scoate();
          URL.revokeObjectURL(url);
          if (audio === a) audio = null;
        });
      },
    ),
  );

  createEffect(
    on(
      () => props.opreste,
      (o) => {
        if (o) audio?.pause();
      },
    ),
  );

  function comutaAscultarea() {
    if (!audio) return;
    if (!audio.paused) audio.pause();
    else void audio.play();
  }

  function sari(e: MouseEvent) {
    if (!audio || !durata()) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    audio.currentTime = ((e.clientX - r.left) / r.width) * durata();
  }

  return (
    <>
      <Show
        when={props.mp3}
        fallback={
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputMp3?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputMp3?.click();
              }
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              setTrage(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setTrage(true);
            }}
            onDragLeave={() => setTrage(false)}
            onDrop={(e) => {
              e.preventDefault();
              setTrage(false);
              puneMp3(e.dataTransfer?.files?.[0]);
            }}
            style={{
              ...(trage()
                ? {
                    ...CUTIE,
                    border: `2px solid ${C.negru}`,
                    background: C.rozDeschis,
                  }
                : CUTIE_GOALA),
              "min-height": "132px",
              "box-sizing": "border-box",
              display: "flex",
              "flex-direction": "column",
              "align-items": "center",
              "justify-content": "center",
              gap: "6px",
              "text-align": "center",
              cursor: "pointer",
            }}
          >
            <Show
              when={!trage()}
              fallback={
                <span style={{ "font-size": "16px", "font-weight": 700 }}>
                  Las-o aici
                </span>
              }
            >
              <Symbol size={28}>upload</Symbol>
              <span
                style={{
                  color: C.text,
                  "font-size": "16px",
                  "font-weight": 700,
                }}
              >
                {props.peTelefon ? "Alege piesa" : "Trage piesa aici"}
              </span>
              <span style={{ color: C.stins, "font-size": "14px" }}>
                {props.peTelefon
                  ? "MP3, maxim 15 MB"
                  : "sau dă click ca s-o alegi · MP3, maxim 15 MB"}
              </span>
            </Show>
          </div>
        }
      >
        {(f) => (
          <div
            style={{
              ...CUTIE,
              padding: "14px",
              display: "flex",
              "align-items": "center",
              gap: "14px",
            }}
          >
            {/* Rozul = acțiunea: butonul de ascultare e de apăsat, nu decor. */}
            <button
              type="button"
              onClick={comutaAscultarea}
              aria-label={
                canta() ? "Pauză" : "Ascultă piesa înainte s-o trimiți"
              }
              style={{
                width: "48px",
                height: "48px",
                "border-radius": "50%",
                border: 0,
                background: C.roz,
                color: C.negru,
                display: "flex",
                "align-items": "center",
                "justify-content": "center",
                "flex-shrink": 0,
                cursor: "pointer",
              }}
            >
              <Symbol size={24} fill>
                {canta() ? "pause" : "play_arrow"}
              </Symbol>
            </button>
            <div style={{ flex: 1, "min-width": 0 }}>
              <div
                style={{
                  display: "flex",
                  "justify-content": "space-between",
                  "align-items": "baseline",
                  gap: "12px",
                }}
              >
                <span
                  style={{
                    color: C.text,
                    "font-size": "16px",
                    "font-weight": 600,
                    overflow: "hidden",
                    "text-overflow": "ellipsis",
                    "white-space": "nowrap",
                  }}
                >
                  {f().name}
                </span>
                <span
                  style={{
                    color: C.stins,
                    "font-size": "14px",
                    "font-variant-numeric": "tabular-nums",
                    "white-space": "nowrap",
                  }}
                >
                  {mmss(pozitie())} / {mmss(durata())} ·{" "}
                  {(f().size / 1024 / 1024).toLocaleString("ro-RO", {
                    maximumFractionDigits: 1,
                  })}{" "}
                  MB
                </span>
              </div>
              <div
                role="slider"
                aria-label="Poziția în piesă"
                aria-valuemin={0}
                aria-valuemax={Math.round(durata())}
                aria-valuenow={Math.round(pozitie())}
                tabIndex={0}
                onClick={sari}
                style={{
                  display: "flex",
                  "align-items": "center",
                  gap: "2px",
                  height: "32px",
                  "margin-top": "6px",
                  cursor: "pointer",
                }}
              >
                <For
                  each={
                    unda().length
                      ? unda()
                      : Array.from({ length: 90 }, () => 0.3)
                  }
                >
                  {(v, k) => (
                    <i
                      style={{
                        flex: 1,
                        "min-width": "2px",
                        "border-radius": "2px",
                        height: `${Math.max(12, v * 100)}%`,
                        background:
                          durata() && k() / 90 < pozitie() / durata()
                            ? C.negru
                            : C.slab,
                      }}
                    />
                  )}
                </For>
              </div>
            </div>
            <button
              type="button"
              onClick={() => inputMp3?.click()}
              style={{ ...butonMic("alb"), "flex-shrink": 0 }}
            >
              Schimbă
            </button>
          </div>
        )}
      </Show>
      <input
        ref={inputMp3}
        type="file"
        accept="audio/mpeg,.mp3"
        hidden
        onChange={(e) => {
          puneMp3(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
    </>
  );
}

/** Mesajul de arătat omului: motivul în română trimis de server în `error`, altfel textul nostru (rețeaua). */
const mesajEroare = (err: unknown, implicit: string) =>
  err instanceof Error &&
  err.message &&
  err.message !== "Cererea n-a mers." &&
  err.name !== "TypeError"
    ? err.message
    : implicit;

/**
 * BBT: „Modifică piesa”, deschis din cardul sesiunii, sub piesa greșită. Comportamentul e al site-ului
 * (`my-camp/[id]/InlocuiesteFisierul.tsx`) și al aplicației (`FoaieModificaPiesa`, fostă `FoaieInlocuiestePiesa`); codul e scris aici de la zero.
 * Două lucruri, fiecare opțional, pe ACEEAȘI piesă:
 * - fișierul (26 nov 2026): alt MP3, când s-a urcat o variantă veche;
 * - coperta (6 dec 2026, userul: „nu se poate înlocui artworkul dacă l-au pus greșit prima dată?”), cu aceeași regulă de
 *   poză ca la încărcare (`ZonaArtwork`): QR pe calculator, camera sau galeria pe telefon.
 * - „Reîncadrează” (6 dec 2026): alt pătrat din poza de acum a copertei, și pe calculator (vezi `reincadreaza`). Pleacă cu
 *   `reincadrare=1`, ca serverul să păstreze poza întreagă pentru reîncadrarea următoare.
 * - titlul și autorii (6 dec 2026, userul: „unii scriu greșit din greșeală și apoi nu mai pot modifica”, apoi „asemenea și
 *   autorii, să-i modifice, să mai adauge”), cu aceeași alegere ca la încărcare (`AlegeAutori`), prin `songs/[id]/detalii`.
 * Like-urile și voturile rămân. Regula (doar producătorii executivi ai sesiunii, până la 03:00 după ultima zi) e pe server,
 * iar butonul apare doar când serverul trimite `poateInlocui`.
 *
 * Respins (ca pe site): ștergerea piesei și urcarea ei din nou. Ar fi pierdut like-urile și voturile.
 * ⚠️ Ordinea, ca pe site: titlul și autorii, apoi coperta, apoi fișierul. Cele mici și care pică rar pleacă întâi: dacă pică
 *   MP3-ul, omul nu le mai reface.
 */
export function InlocuiesteFisierul(props: {
  piesa: {
    id: string;
    title: string;
    coverUrl?: string | null;
    uploadedBy: { id: string; numeComplet: string; numeAfisat?: string | null };
    contributori?: {
      id: string;
      numeComplet: string;
      numeAfisat?: string | null;
    }[];
  };
  /** Sesiunea piesei: ciorna QR a copertei se cere pe ea. */
  sesiuneId: string;
  /** Pentru autori, ca la încărcare. */
  colegiSesiune: OmTabara[];
  producatori: OmTabara[];
  oameniTabara: OmTabara[];
  echipaBBT?: OmTabara[];
  euId: string;
  /** Ceva s-a schimbat pe piesă: lista se recitește și panoul se închide. */
  laInlocuit: () => void;
  laInchide: () => void;
}) {
  const sesiune = useSesiune();
  const peTelefon = ePeTelefon();
  const [mp3, setMp3] = createSignal<File | null>(null);
  const [durata, setDurata] = createSignal(0);
  const [artwork, setArtwork] = createSignal<Artwork | null>(null);
  // Zona copertei (pe calculator QR-ul cere o ciornă pe server) se deschide doar când omul chiar vrea altă copertă.
  const [schimbCoperta, setSchimbCoperta] = createSignal(false);
  // Coperta deja urcată, când MP3-ul de după ea a picat: panoul rămâne deschis cu eroarea, deci o arătăm aici, iar lista
  // se recitește la închidere. Pe site lista primește coperta pe loc; aici recitirea ar fi putut închide panoul cu eroarea.
  const [copertaNoua, setCopertaNoua] = createSignal<string | null>(null);
  const [eroare, setEroare] = createSignal("");
  const [trimite, setTrimite] = createSignal(false);

  // ── Titlul și autorii, cum sunt acum pe piesă, citiți o dată la deschidere. Cine a urcat-o rămâne autor fix
  // (`contributoriPermisi` pe server).
  const autoriInitiali = untrack(() =>
    props.piesa.contributori?.length
      ? props.piesa.contributori.map((c) => c.id)
      : [props.piesa.uploadedBy.id],
  );
  const cunoscuti = untrack((): OmTabara[] => [
    props.piesa.uploadedBy,
    ...(props.piesa.contributori ?? []),
  ]);
  const [titlu, setTitlu] = createSignal(untrack(() => props.piesa.title));
  const [alesi, setAlesi] = createSignal<string[]>(autoriInitiali);
  // Salvate deja pe server (când pică apoi coperta sau MP3-ul): lista se recitește la închidere, ca la copertă.
  const [detaliiSalvate, setDetaliiSalvate] = createSignal(false);
  // Ce e acum pe server. Mutat după o salvare reușită: dacă pică apoi coperta sau MP3-ul, a doua apăsare nu le mai retrimite.
  const [baza, setBaza] = createSignal({
    titlu: untrack(() => props.piesa.title),
    autori: autoriInitiali,
  });
  const titluSchimbat = () => titlu().trim() !== baza().titlu;
  const autoriSchimbati = () =>
    alesi().length !== baza().autori.length ||
    alesi().some((id) => !baza().autori.includes(id));
  const areSchimbari = () =>
    !!mp3() || !!artwork() || titluSchimbat() || autoriSchimbati();

  // Poza din care se reîncadrează, adusă de server; `veche` = piesa n-are poza întreagă, doar pătratul de acum.
  const [deReincadrat, setDeReincadrat] = createSignal<{
    blob: Blob;
    veche: boolean;
  } | null>(null);
  const [aduceReincadrare, setAduceReincadrare] = createSignal(false);

  const copertaActuala = () => copertaNoua() ?? props.piesa.coverUrl ?? null;
  const inchide = () =>
    copertaNoua() || detaliiSalvate() ? props.laInlocuit() : props.laInchide();
  /** Pătratul nou ales cu „Reîncadrează”, încă nesalvat. */
  const reincadrat = () => {
    const a = artwork();
    return a?.tip === "fisier" && a.reincadrare ? a : null;
  };

  // Previzualizarea pătratului reîncadrat se eliberează la schimbare sau la închiderea panoului. Pe cea din „Schimbă
  // coperta” o eliberează `ZonaArtwork`.
  createEffect(
    on(reincadrat, (a) => {
      if (a) onCleanup(() => URL.revokeObjectURL(a.previzualizare));
    }),
  );

  /**
   * „Reîncadrează” (6 dec 2026, userul: „putem să facem un buton de reîncadrează?”): alt pătrat din ACEEAȘI poză, deci merge
   * și pe calculator (userul: „Și de pe calculator”), fără regula „poza doar de pe telefon”. Poza o dă serverul (`GET
   * .../coperta`, cu același token ca POST-ul): cea întreagă, dacă piesa a urcat după 6 dec 2026, altfel coperta de acum, din
   * care se poate doar mări. Ca pe site (`my-camp/[id]/InlocuiesteFisierul.tsx`).
   */
  async function reincadreaza() {
    if (aduceReincadrare()) return;
    setAduceReincadrare(true);
    setEroare("");
    try {
      const r = await raspunsCont(
        sesiune(),
        `/api/public/songs/${props.piesa.id}/coperta`,
      );
      const veche = r.headers.get("X-Coperta-Sursa") !== "original";
      setDeReincadrat({ blob: await r.blob(), veche });
    } catch (err) {
      // Serverul trimite motivul în română (ex. „Piesa n-are copertă de reîncadrat”); restul e rețeaua.
      setEroare(
        mesajEroare(err, "Poza n-a putut fi deschisă. Încearcă din nou."),
      );
    } finally {
      setAduceReincadrare(false);
    }
  }

  async function salveaza() {
    const f = mp3();
    const a = artwork();
    if (!areSchimbari() || trimite()) return;
    if (!titlu().trim()) return setEroare("Titlul nu poate rămâne gol.");
    setTrimite(true);
    setEroare("");
    try {
      if (titluSchimbat() || autoriSchimbati()) {
        try {
          await cerereCont(
            sesiune(),
            `/api/public/songs/${props.piesa.id}/detalii`,
            {
              // Fără `content-type` scris aici: `raspunsCont` îl pune singur la corp text.
              method: "POST",
              body: JSON.stringify({
                ...(titluSchimbat() ? { titlu: titlu().trim() } : {}),
                ...(autoriSchimbati() ? { contributorIds: alesi() } : {}),
              }),
            },
          );
          setDetaliiSalvate(true);
          setBaza({ titlu: titlu().trim(), autori: alesi() });
        } catch (err) {
          // Ex. „Tabăra s-a terminat, titlul și autorii nu se mai pot schimba”; restul e rețeaua.
          setEroare(
            mesajEroare(
              err,
              "Titlul și autorii nu s-au salvat. Încearcă din nou.",
            ),
          );
          return;
        }
      }
      if (a) {
        try {
          const fd = new FormData();
          if (a.tip === "ciorna") fd.append("artworkToken", a.token);
          else {
            fd.append(
              "cover",
              new File([a.blob], "artwork.jpg", { type: "image/jpeg" }),
            );
            // Reîncadrarea păstrează poza întreagă de pe server; o poză nouă își trimite propria poză întreagă.
            if (a.reincadrare) fd.append("reincadrare", "1");
            else if (a.original)
              fd.append(
                "coverOriginal",
                new File([a.original], "original.jpg", { type: "image/jpeg" }),
              );
          }
          const d = await cerereCont<{ id: string; coverUrl: string | null }>(
            sesiune(),
            `/api/public/songs/${props.piesa.id}/coperta`,
            { method: "POST", body: fd },
          );
          setCopertaNoua(d.coverUrl ?? null);
          setArtwork(null);
          setSchimbCoperta(false);
        } catch (err) {
          // Serverul trimite motivul în română în `error` (ex. „Artwork-ul trebuie să fie pătrat”); restul e rețeaua.
          setEroare(mesajEroare(err, "Coperta n-a urcat. Încearcă din nou."));
          return;
        }
      }
      if (f) {
        try {
          const fd = new FormData();
          fd.append("file", f);
          if (durata()) fd.append("duration", String(Math.round(durata())));
          await cerereCont(
            sesiune(),
            `/api/public/songs/${props.piesa.id}/fisier`,
            { method: "POST", body: fd },
          );
        } catch (err) {
          // Ex. „Tabăra s-a terminat…”; restul e rețeaua.
          setEroare(mesajEroare(err, "Fișierul n-a urcat. Încearcă din nou."));
          return;
        }
      }
      props.laInlocuit();
    } finally {
      setTrimite(false);
    }
  }

  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "14px",
        "margin-top": "6px",
        "padding-top": "16px",
        "border-top": `1px solid ${C.linie}`,
      }}
    >
      <div style={{ display: "flex", "flex-direction": "column", gap: "8px" }}>
        <p
          style={{
            margin: 0,
            color: C.text,
            "font-size": "20px",
            "font-weight": 700,
          }}
        >
          Modifică piesa
        </p>
        {/* Titlul piesei ca text, nu pastilă: lângă butoane ar fi arătat ca încă un buton (regula pastilelor, ca pe site). */}
        <span style={{ color: C.stins, "font-size": "14px" }}>
          {baza().titlu}
        </span>
      </div>
      <p style={{ margin: 0, color: C.text, "font-size": "16px" }}>
        Ai greșit titlul, autorii, coperta sau ai pus altă variantă? Schimbă
        aici ce a ieșit greșit. Like-urile și voturile rămân.
      </p>

      {/* ── Coperta */}
      <div>
        <TitluParte>Artwork</TitluParte>
        <Switch
          fallback={
            <div
              style={{ display: "flex", "align-items": "center", gap: "16px" }}
            >
              <Show
                when={reincadrat()?.previzualizare ?? copertaActuala()}
                fallback={
                  <span
                    style={{
                      width: "80px",
                      height: "80px",
                      "border-radius": "12px",
                      background: C.galben,
                      "flex-shrink": 0,
                    }}
                  />
                }
              >
                {(url) => (
                  <img
                    src={url()}
                    alt=""
                    style={{
                      width: "80px",
                      height: "80px",
                      "border-radius": "12px",
                      "object-fit": "cover",
                      "flex-shrink": 0,
                    }}
                  />
                )}
              </Show>
              {/* Unul sub altul, lângă coperta de 80 px: pe un rând, la 375 px, al doilea buton s-ar fi rupt dedesubt. */}
              <div
                style={{
                  display: "flex",
                  "flex-direction": "column",
                  "align-items": "flex-start",
                  gap: "8px",
                }}
              >
                <Show
                  when={reincadrat()}
                  fallback={
                    <button
                      type="button"
                      onClick={() => {
                        setEroare("");
                        setSchimbCoperta(true);
                      }}
                      disabled={trimite()}
                      style={butonMic("alb")}
                    >
                      Schimbă coperta
                    </button>
                  }
                >
                  <button
                    type="button"
                    onClick={() => setArtwork(null)}
                    disabled={trimite()}
                    style={butonMic("alb")}
                  >
                    Păstrează coperta veche
                  </button>
                </Show>
                {/* Doar unde există o copertă: fără ea piesa arată afișul taberei, din care nu se decupează. */}
                <Show when={copertaActuala()}>
                  <button
                    type="button"
                    onClick={reincadreaza}
                    disabled={aduceReincadrare() || trimite()}
                    style={butonMic("alb")}
                  >
                    <Symbol size={16}>crop</Symbol>
                    {aduceReincadrare() ? "Se deschide…" : "Reîncadrează"}
                  </button>
                </Show>
              </div>
            </div>
          }
        >
          <Match when={deReincadrat()} keyed>
            {(d) => (
              <div
                style={{
                  ...CUTIE,
                  display: "flex",
                  "flex-direction": "column",
                  gap: "12px",
                }}
              >
                <Show when={d.veche}>
                  <p
                    style={{
                      margin: 0,
                      color: C.stins,
                      "font-size": "14px",
                      "text-align": "center",
                    }}
                  >
                    Piesa a urcat înainte să păstrăm poza întreagă, așa că poți
                    alege doar din coperta de acum.
                  </p>
                </Show>
                <DecupajPatrat
                  fisier={d.blob}
                  textRenunt="Anulează"
                  laRenunt={() => setDeReincadrat(null)}
                  laGata={(blob) => {
                    setArtwork({
                      tip: "fisier",
                      blob,
                      previzualizare: URL.createObjectURL(blob),
                      reincadrare: true,
                    });
                    setDeReincadrat(null);
                  }}
                />
              </div>
            )}
          </Match>
          <Match when={schimbCoperta()}>
            <div
              style={{
                display: "flex",
                "flex-direction": "column",
                gap: "8px",
                "align-items": "stretch",
              }}
            >
              <ZonaArtwork
                sesiuneId={props.sesiuneId}
                peTelefon={peTelefon}
                artwork={artwork()}
                laArtwork={setArtwork}
                laEroare={setEroare}
              />
              <button
                type="button"
                onClick={() => {
                  setArtwork(null);
                  setSchimbCoperta(false);
                }}
                disabled={trimite()}
                style={{ ...butonMic("alb"), "align-self": "flex-start" }}
              >
                Păstrează coperta veche
              </button>
            </div>
          </Match>
        </Switch>
      </div>

      {/* ── Titlu */}
      <label style={{ display: "block" }}>
        <TitluParte>Titlu</TitluParte>
        <input
          type="text"
          value={titlu()}
          onInput={(e) => setTitlu(e.currentTarget.value)}
          placeholder="ex. Deep House de dimineață"
          maxLength={160}
          style={CAMP}
        />
      </label>

      {/* ── Fișierul */}
      <div>
        <TitluParte>Piesa</TitluParte>
        <ZonaMp3
          mp3={mp3()}
          laAlege={setMp3}
          laDurata={setDurata}
          laEroare={setEroare}
          peTelefon={peTelefon}
          opreste={trimite()}
        />
      </div>

      <AlegeAutori
        colegiSesiune={props.colegiSesiune}
        producatori={props.producatori}
        oameniTabara={props.oameniTabara}
        echipaBBT={props.echipaBBT}
        cunoscuti={cunoscuti}
        euId={props.euId}
        fix={props.piesa.uploadedBy.id}
        alesi={alesi()}
        laAlesi={setAlesi}
      />

      <Show when={eroare()}>
        <p style={{ margin: 0, color: C.rosu, "font-size": "14px" }}>
          {eroare()}
        </p>
      </Show>

      <div
        style={{
          display: "flex",
          "flex-wrap": "wrap",
          "align-items": "center",
          gap: "8px",
        }}
      >
        <Buton
          piele="roz"
          onClick={salveaza}
          dezactivat={!areSchimbari() || trimite()}
        >
          {trimite() ? "Se salvează…" : "Salvează"}
        </Buton>
        <Buton piele="alb" onClick={inchide}>
          Anulează
        </Buton>
      </div>
    </div>
  );
}
