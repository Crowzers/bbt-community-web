import {
  For,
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
 * BBT: votul de Banger de la listening party (3 dec 2026), în hub: echipa apasă „Pornește votul” din admin, votul ține
 * 10 minute și se închide singur, iar votul e FINAL. Design: `admin/docs/plans/2026-12-03-vot-live-la-party-design.md`
 * din monorepo, schițele în `reports/vot-party-schite.html` (secțiunea 4). Același comportament în aplicație
 * (`mobil/src/cont/VotParty.tsx`).
 *
 * ⚠️ Până pe 3 dec hub-ul își socotea singur „votul e închis” din `dataEnd`. Starea vine acum DOAR de la server
 * (`camps/[id]/vot-party`, cu rezerva `votBangerStare` din `info`).
 */

export type StareVot = "nepornit" | "deschis" | "inchis";

/** Forma din `StareVotParty` (`admin/lib/votParty.ts`), plus `votulMeu`. Un câmp nou acolo se adaugă și aici. */
export interface VotParty {
  stare: StareVot;
  pornitLa: string | null;
  seInchideLa: string | null;
  /** Ora serverului: ceasul de pe ecran se ține după ea, nu după ceasul calculatorului. */
  acum: string;
  durataMinute: number;
  auVotat: number;
  potVota: number;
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
 * Starea votului, reluată la fiecare `changed` de pe fluxul playlistului (vot nou, pornire, închidere) și la zero pe ceas.
 * `activ` = merită cerută; `urmareste` = ține fluxul deschis. `laSchimbare` primește aceleași semnale, ca fila Piese să-și
 * reia lista pe aceeași conexiune, nu pe a doua.
 *
 * ⚠️ Ceasul merge după ora SERVERULUI (`acum` din răspuns): un calculator cu ora greșită ar fi arătat votul închis cât încă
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

  const seInchideLa = createMemo(() => {
    const v = vot();
    return v?.stare === "deschis" && v.seInchideLa
      ? Date.parse(v.seInchideLa)
      : null;
  });
  createEffect(() => {
    if (seInchideLa() == null) return;
    const t = setInterval(() => setAcum(Date.now()), 1000);
    onCleanup(() => clearInterval(t));
  });
  const ramasMs = () => {
    const s = seInchideLa();
    return s == null ? null : Math.max(0, s - (acum() + decalaj()));
  };

  // La zero, starea se reia: prima citire de după închidere încoronează piesa pe server. A doua încercare, peste câteva
  // secunde, prinde cazul în care serverul încă spunea „deschis” (câteva sute de milisecunde de rețea).
  const laZero = createMemo(() => ramasMs() === 0);
  createEffect(() => {
    if (!laZero()) return;
    semnal();
    const t = setTimeout(() => untrack(() => void reincarca()), 3000);
    onCleanup(() => clearTimeout(t));
  });

  return { vot, ramasMs, reincarca };
}

/** „9:05” */
export const ceas = (ms: number) => {
  const sec = Math.ceil(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

/**
 * Ziua listening party-ului: ultima zi a taberei. `dataEnd` e miezul nopții UTC (02:00-03:00 la noi), iar party-ul se
 * poate termina după miezul nopții, deci fereastra ține până dimineața zilei de după. Ca în aplicație.
 */
export function eZiuaParty(dataEnd: string, acum = Date.now()) {
  const inceput = Date.parse(dataEnd);
  return acum >= inceput && acum < inceput + 30 * 60 * 60 * 1000;
}

const voturi = (n: number) => `${n} ${n === 1 ? "vot" : "voturi"}`;

/** Pastila neagră a ceasului, „⏱ 9:12”, ca în schiță. */
export function PastilaCeas(props: { ms: number | null }) {
  return (
    <Show when={props.ms !== null}>
      <span
        aria-label={`Votul se închide în ${ceas(props.ms ?? 0)}`}
        style={{
          display: "inline-flex",
          "align-items": "center",
          gap: "6px",
          "flex-shrink": 0,
          padding: "6px 12px",
          "border-radius": "999px",
          background: C.negru,
          color: C.peNegru,
          "font-size": "14px",
          "font-weight": 700,
          "font-variant-numeric": "tabular-nums",
        }}
      >
        <Symbol size={16}>timer</Symbol>
        {ceas(props.ms ?? 0)}
      </span>
    </Show>
  );
}

/** Barele live, după vot (P8): fiecare piesă, în ordinea ascultării, cu bara proporțională cu piesa din frunte. */
export function BareVot(props: { vot: VotParty }) {
  const max = () => Math.max(1, ...props.vot.piese.map((p) => p.nrVoturi));
  return (
    <div style={{ display: "flex", "flex-direction": "column", gap: "10px" }}>
      <div>
        <p
          style={{
            margin: 0,
            color: C.text,
            "font-size": "16px",
            "font-weight": 700,
          }}
        >
          Cum stă votul
        </p>
        <p style={{ margin: "2px 0 0", color: C.stins, "font-size": "14px" }}>
          {props.vot.auVotat} din {props.vot.potVota} au votat
        </p>
      </div>
      <For each={props.vot.piese}>
        {(p) => (
          <div
            aria-label={`${p.titlu}, ${voturi(p.nrVoturi)}`}
            style={{ display: "flex", "align-items": "center", gap: "12px" }}
          >
            <div
              style={{
                flex: 1,
                "min-width": 0,
                display: "flex",
                "flex-direction": "column",
                gap: "6px",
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
                {p.titlu}
              </span>
              <span
                style={{
                  display: "block",
                  height: "10px",
                  "border-radius": "999px",
                  background: C.fundal,
                  overflow: "hidden",
                }}
              >
                <span
                  style={{
                    display: "block",
                    height: "100%",
                    width: `${(p.nrVoturi / max()) * 100}%`,
                    "border-radius": "999px",
                    background: C.roz,
                    transition: "width 300ms ease",
                  }}
                />
              </span>
            </div>
            <span
              style={{
                "min-width": "32px",
                "text-align": "right",
                color: C.text,
                "font-size": "20px",
                "font-weight": 700,
                "font-variant-numeric": "tabular-nums",
              }}
            >
              {p.nrVoturi}
            </span>
          </div>
        )}
      </For>
    </div>
  );
}

/** „Ai votat „Titlu”.”, cu bifa, ca în schiță. */
export function AiVotat(props: { titlu: string }) {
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
      <span style={{ color: C.text, "font-size": "16px", "font-weight": 600 }}>
        Ai votat „{props.titlu}”.
      </span>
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
              Nicio piesă n-a strâns minimum {v().minimVoturi} voturi, deci tabăra n-are Banger.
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
  laVotat: (r: {
    votulMeu: string | null;
    voturi: Record<string, number>;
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
