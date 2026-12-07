import {
  JSX,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
} from "solid-js";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EroareCont, cerereCont } from "../../tokenBbt";
import { useSesiune } from "../date";
import { Buton, C, Fereastra } from "../ui";

import { deschideStreamCont } from "./streamCont";

/**
 * BBT: votul de Banger în hub, DUPĂ party (7 dec 2026): se deschide singur a doua zi după party la 12:00 și se închide în
 * ziua următoare la 20:00, ora României, iar votul e FINAL. Cât e deschis, voturile sunt ascunse pentru toată tabăra,
 * inclusiv pentru cine a votat: câștigătorul se anunță la 20:00. Design: `admin/docs/plans/2026-12-07-vot-dupa-party-design.md`
 * din monorepo (§3, textele). Același comportament în aplicație (`mobil/src/cont/VotParty.tsx`).
 *
 * Istoria, ca să nu se repornească fără cerere: 3 – 7 dec votul ținea 10 minute la party, pornit de echipă, cu ceas mm:ss
 * și bare live. La primul party real au votat 16 din 26 („nimeni nu poate să voteze fix atunci pentru că e prea beat”).
 * Ceasul și barele au plecat: un ceas cu minute pe 32 de ore n-are sens, iar barele ar fi arătat cine conduce.
 *
 * ⚠️ Până pe 3 dec hub-ul își socotea singur „votul e închis” din `dataEnd`. Starea vine DOAR de la server
 * (`camps/[id]/vot-party`, cu rezerva `votBangerStare` din `info`).
 */

export type StareVot = "nepornit" | "deschis" | "inchis";
/** `dupaParty`: votul de după party (din 7 dec 2026). `laParty`: votul de 10 minute de la party (doar tabăra din 6 dec). */
export type FelVot = "dupaParty" | "laParty";

/**
 * Forma din `StareVotParty` (`admin/lib/votParty.ts`), plus `votulMeu`. Un câmp nou acolo se adaugă și aici.
 * ⚠️ Din 7 dec 2026 `nrVoturi` vine 0 cât e votul deschis (`voturiAscunse`): nu înseamnă nimic și nu se arată.
 */
export interface VotParty {
  stare: StareVot;
  /** `null` = tabăra n-are vot. Lipsă = admin mai vechi. */
  fel?: FelVot | null;
  deschideLa?: string | null;
  /** Câmp vechi (= `deschideLa`), păstrat de server pentru aplicațiile instalate. */
  pornitLa: string | null;
  seInchideLa: string | null;
  /** Ora serverului: „azi”, „mâine” și trecerea la deschis/închis se țin după ea, nu după ceasul calculatorului. */
  acum: string;
  /** Câmp vechi, nefolosit din 7 dec 2026 (era ceasul de 10 minute). */
  durataMinute: number;
  auVotat: number;
  potVota: number;
  /** `true` cât e votul deschis: `nrVoturi` vine 0 pentru toată tabăra. */
  voturiAscunse?: boolean;
  piese: {
    id: string;
    titlu: string;
    coverUrl: string | null;
    autori: { id: string; nume: string; avatarUrl: string | null }[];
    nrVoturi: number;
    isBanger: boolean;
  }[];
  /** Doar după închidere. `null` și închis = nicio piesă n-a strâns `minimVoturi`. */
  castigatoareId: string | null;
  minimVoturi: number;
  /** Piesa votată de om, de pe orice aparat (și de la laptopul echipei), sau `null`. */
  votulMeu: string | null;
}

/**
 * Starea votului, reluată la fiecare `changed` de pe fluxul playlistului (vot nou, deschidere, închidere) și la ora
 * deschiderii sau a închiderii. `activ` = merită cerută; `urmareste` = ține fluxul deschis. `laSchimbare` primește
 * aceleași semnale, ca fila Piese să-și reia lista pe aceeași conexiune, nu pe a doua. `acum` = ora serverului, pentru
 * „azi” / „mâine” din texte.
 *
 * ⚠️ Ora merge după ora SERVERULUI (`acum` din răspuns): un calculator cu ora greșită ar fi arătat votul închis cât încă
 * se putea vota. ⚠️ Cererile și fluxul pornesc în `untrack`: citesc sesiunea, iar efectul n-are voie să se refacă după ea.
 */
export function useVotParty(o: {
  campId: () => string;
  activ: () => boolean;
  urmareste: () => boolean;
  laSchimbare?: () => void;
}) {
  const sesiune = useSesiune();
  const [vot, setVot] = createSignal<VotParty | null>(null);
  // Ora serverului minus ora calculatorului, din ultima citire.
  const [decalaj, setDecalaj] = createSignal(0);
  const [acum, setAcum] = createSignal(Date.now());
  // Doar ultimul răspuns contează: unul vechi, ajuns după unul nou, ar fi readus votul la „n-ai votat”.
  let ultima = 0;

  async function reincarca() {
    const nr = ++ultima;
    const trimisLa = Date.now();
    let v: VotParty;
    try {
      v = await cerereCont<VotParty>(
        sesiune(),
        `/api/public/camps/${o.campId()}/vot-party`,
      );
    } catch {
      return; // rămâne starea de dinainte; următorul semnal reîncearcă
    }
    if (nr !== ultima) return;
    const primitLa = Date.now();
    setDecalaj(Date.parse(v.acum) - (trimisLa + primitLa) / 2);
    setAcum(primitLa);
    setVot(v);
  }

  const semnal = () =>
    untrack(() => {
      void reincarca();
      o.laSchimbare?.();
    });

  createEffect(() => {
    if (o.activ()) untrack(() => void reincarca());
  });

  createEffect(() => {
    if (!o.urmareste()) return;
    const campId = o.campId();
    const flux = untrack(() =>
      deschideStreamCont(
        sesiune,
        (bilet) =>
          `/api/public/camps/${campId}/playlist/stream?token=${encodeURIComponent(bilet)}`,
        semnal,
      ),
    );
    onCleanup(() => flux.inchide());
  });

  // Următoarea schimbare de stare: deschiderea (12:00) sau închiderea (20:00). Fără ceas pe secunde (7 dec 2026): votul
  // ține ~32 de ore. Ora se reia cel mult la 30 de secunde, ca „azi” / „mâine” să treacă la miezul nopții și pagina să
  // prindă ora fixă fără un temporizator de o zi (browserul îl amână oricum într-o filă din fundal).
  const granita = createMemo(() => {
    const v = vot();
    const deschideLa = v?.deschideLa ?? v?.pornitLa ?? null;
    if (v?.stare === "nepornit" && deschideLa) return Date.parse(deschideLa);
    if (v?.stare === "deschis" && v.seInchideLa)
      return Date.parse(v.seInchideLa);
    return null;
  });
  const acumServer = () => acum() + decalaj();
  const trecut = createMemo(() => {
    const g = granita();
    return g != null && acumServer() >= g;
  });
  createEffect(() => {
    const g = granita();
    if (g == null || trecut()) return;
    const t = setTimeout(
      () => setAcum(Date.now()),
      Math.max(250, Math.min(30_000, g - acumServer())),
    );
    onCleanup(() => clearTimeout(t));
  });

  // La oră, starea se reia: prima citire de după închidere încoronează piesa pe server. A doua încercare, peste câteva
  // secunde, prinde cazul în care serverul încă spunea starea veche (câteva sute de milisecunde de rețea).
  createEffect(() => {
    if (!trecut()) return;
    semnal();
    const t = setTimeout(() => untrack(() => void reincarca()), 3000);
    onCleanup(() => clearTimeout(t));
  });

  return { vot, acum: acumServer, reincarca };
}

// ─── Ziua și ora, pe ceasul României ─────────────────────────────────────────

const LUNI = [
  "ianuarie",
  "februarie",
  "martie",
  "aprilie",
  "mai",
  "iunie",
  "iulie",
  "august",
  "septembrie",
  "octombrie",
  "noiembrie",
  "decembrie",
];
const ZILE = [
  "duminică",
  "luni",
  "marți",
  "miercuri",
  "joi",
  "vineri",
  "sâmbătă",
];

/**
 * Ziua și ora pe ceasul României, oriunde ar fi omul: votul se închide la 20:00 în România, iar un om plecat după tabără la
 * Londra ar fi citit „19:00” lângă un anunț care spune 20:00. (Aplicația socotește la fel fără `Intl`, care pe Hermes nu e
 * sigur cu fus orar; în browser e.)
 */
const partiRomania = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Bucharest",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function peCeasulRomaniei(ms: number) {
  const p = Object.fromEntries(
    partiRomania.formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
  );
  return {
    zi: Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)),
    ora: `${p.hour}:${p.minute}`,
  };
}

/**
 * Când se deschide sau se închide votul, pentru texte: „azi la 12:00”, „mâine la 20:00”, iar mai departe ziua:
 * „luni la 20:00” sau, cu `cuData`, „luni, 14 decembrie, la 20:00”. `acum` = ora serverului. Ca în aplicație.
 */
export function candVot(
  iso: string,
  acum: number,
  o: { cuData?: boolean } = {},
) {
  const t = peCeasulRomaniei(Date.parse(iso));
  const zile = Math.round((t.zi - peCeasulRomaniei(acum).zi) / 86_400_000);
  if (zile === 0) return `azi la ${t.ora}`;
  if (zile === 1) return `mâine la ${t.ora}`;
  const d = new Date(t.zi);
  const zi = ZILE[d.getUTCDay()];
  // Peste o săptămână, ziua singură ar fi ambiguă: atunci merge și data.
  if (o.cuData || zile < 0 || zile > 6)
    return `${zi}, ${d.getUTCDate()} ${LUNI[d.getUTCMonth()]}, la ${t.ora}`;
  return `${zi} la ${t.ora}`;
}

/** „16 din 26 au votat”. Doar numărul celor care au votat, nu și pe ce piesă: clasamentul rămâne ascuns până la 20:00. */
export function CatiAuVotat(props: { vot: VotParty | null }) {
  return (
    <Show when={props.vot && props.vot.potVota > 0}>
      <p style={{ margin: 0, color: C.stins, "font-size": "14px" }}>
        {props.vot!.auVotat} din {props.vot!.potVota} au votat
      </p>
    </Show>
  );
}

const voturi = (n: number) => `${n} ${n === 1 ? "vot" : "voturi"}`;

/**
 * „Ai votat „Titlu”.”, cu bifa, ca în schiță, și sub el când se anunță câștigătorul. ⚠️ Fără bare și fără cifre după vot
 * (7 dec 2026): până la 20:00 nici cine a votat nu vede cum stă votul.
 */
export function AiVotat(props: { titlu: string; anuntLa?: string | null }) {
  return (
    <div
      style={{
        display: "flex",
        "align-items": "center",
        gap: "12px",
        padding: "14px",
        "border-radius": "18px",
        background: C.rozDeschis,
      }}
    >
      <span
        style={{
          width: "32px",
          height: "32px",
          "flex-shrink": 0,
          display: "flex",
          "align-items": "center",
          "justify-content": "center",
          "border-radius": "999px",
          background: C.negru,
          color: C.peNegru,
        }}
      >
        <Symbol size={18}>check</Symbol>
      </span>
      <div style={{ "min-width": 0 }}>
        <p
          style={{
            margin: 0,
            color: C.text,
            "font-size": "16px",
            "font-weight": 600,
          }}
        >
          Ai votat „{props.titlu}”.
        </p>
        <Show when={props.anuntLa}>
          <p style={{ margin: "2px 0 0", color: C.stins, "font-size": "16px" }}>
            Câștigătorul se anunță {props.anuntLa}.
          </p>
        </Show>
      </div>
    </div>
  );
}

/** După închidere: piesa câștigătoare sau motivul pentru care nu există una (minimum `minimVoturi`). */
export function RezultatVot(props: {
  vot: VotParty | null;
  coperta: (songId: string, coverUrl: string | null) => string | null;
}) {
  const castig = () =>
    props.vot?.piese.find((p) => p.id === props.vot?.castigatoareId);
  return (
    <Show when={props.vot}>
      {(v) => (
        <Show
          when={castig()}
          fallback={
            <p style={{ margin: 0, color: C.text, "font-size": "16px" }}>
              Nicio piesă n-a strâns minimum {v().minimVoturi} voturi, așa că
              tabăra n-are Big Banger.
            </p>
          }
        >
          {(c) => (
            <div
              style={{ display: "flex", "align-items": "center", gap: "12px" }}
            >
              <Show
                when={props.coperta(c().id, c().coverUrl)}
                fallback={<span style={{ ...COPERTA, background: C.galben }} />}
              >
                {(url) => <img src={url()} alt="" style={COPERTA} />}
              </Show>
              <div style={{ "min-width": 0 }}>
                <p
                  style={{
                    margin: 0,
                    color: C.text,
                    "font-size": "16px",
                    "font-weight": 700,
                  }}
                >
                  Big Banger: {c().titlu}, {voturi(c().nrVoturi)}
                </p>
                <Show when={c().autori.length}>
                  <p
                    style={{
                      margin: "2px 0 0",
                      color: C.stins,
                      "font-size": "14px",
                    }}
                  >
                    {c()
                      .autori.map((a) => a.nume)
                      .join(", ")}
                  </p>
                </Show>
              </div>
            </div>
          )}
        </Show>
      )}
    </Show>
  );
}

const COPERTA: JSX.CSSProperties = {
  width: "56px",
  height: "56px",
  "flex-shrink": 0,
  "border-radius": "12px",
  "object-fit": "cover",
  display: "block",
};

/**
 * Confirmarea votului final (P6): „Votezi „Titlu”?”. 409 („Ai votat deja”, sau votul s-a închis între timp) nu e o
 * eroare de arătat: pagina își reia starea și trece singură pe „Votul tău” sau pe „Votul s-a închis”.
 */
export function FereastraVot(props: {
  piesa: { id: string; titlu: string; coperta: string | null };
  laInchidere: () => void;
  /**
   * ⚠️ Din 7 dec 2026 serverul întoarce `voturi: {}` și `voturiAscunse: true` cât e votul deschis: voturile rămân ascunse
   * și pentru cine tocmai a votat.
   */
  laVotat: (r: {
    votulMeu: string | null;
    voturi: Record<string, number>;
    voturiAscunse?: boolean;
  }) => void;
  laRefuzat: () => void;
}) {
  const sesiune = useSesiune();
  const [lucreaza, setLucreaza] = createSignal(false);
  const [eroare, setEroare] = createSignal("");

  async function trimite() {
    if (lucreaza()) return;
    setLucreaza(true);
    setEroare("");
    try {
      props.laVotat(
        await cerereCont<{
          votulMeu: string | null;
          voturi: Record<string, number>;
          voturiAscunse?: boolean;
        }>(sesiune(), `/api/public/songs/${props.piesa.id}/vote`, {
          method: "POST",
        }),
      );
    } catch (e) {
      if (e instanceof EroareCont && e.status === 409) return props.laRefuzat();
      setEroare(
        e instanceof EroareCont
          ? e.message
          : "Votul n-a mers. Încearcă din nou.",
      );
    } finally {
      setLucreaza(false);
    }
  }

  return (
    <Fereastra
      titlu={`Votezi „${props.piesa.titlu}”?`}
      laInchidere={() => !lucreaza() && props.laInchidere()}
    >
      <div style={{ display: "flex", "flex-direction": "column", gap: "12px" }}>
        <Show when={props.piesa.coperta}>
          {(url) => (
            <img
              src={url()}
              alt=""
              style={{
                ...COPERTA,
                width: "72px",
                height: "72px",
                "border-radius": "14px",
              }}
            />
          )}
        </Show>
        <p
          style={{
            margin: 0,
            color: C.stins,
            "font-size": "16px",
            "line-height": "1.4",
          }}
        >
          După ce trimiți, votul rămâne așa. Nu-l mai poți muta pe altă piesă.
        </p>
        <Show when={eroare()}>
          <p style={{ margin: 0, color: C.rosu, "font-size": "14px" }}>
            {eroare()}
          </p>
        </Show>
        <div
          style={{
            display: "flex",
            "flex-direction": "column",
            gap: "10px",
            "margin-top": "8px",
          }}
        >
          <Buton lat dezactivat={lucreaza()} onClick={() => void trimite()}>
            {lucreaza() ? "Se trimite..." : "Da, trimit votul"}
          </Buton>
          <Buton
            lat
            piele="alb"
            dezactivat={lucreaza()}
            onClick={() => props.laInchidere()}
          >
            Mă mai gândesc
          </Buton>
        </div>
      </div>
    </Fereastra>
  );
}
