import { For, JSX, Match, Show, Switch, createSignal, onMount } from "solid-js";

import { useDevice } from "@revolt/common";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EroareCont, raspunsCont, uitaTokenBbt } from "../tokenBbt";

import { useSesiune } from "./date";
import { Buton, C, Fereastra, Sectiune } from "./ui";

/**
 * BBT: „Dispozitivele tale” (9 dec 2026, varianta A aleasă de user): unde e omul logat, cu „Ieși” pe fiecare rând și
 * „Ieși de pe toate celelalte” jos. Aceeași listă pe site (`website/.../dashboard/setari/DispozitiveleTale.tsx`), în
 * aplicația de telefon și pe PC; datele vin din admin (`/api/public/participant/dispozitive`). Design în platformă:
 * `admin/docs/plans/2026-12-09-dispozitivele-tale-design.md`. Scrisă aici de la zero după comportamentul site-ului.
 *
 * „Acest dispozitiv” îl știe adminul din tokenul cerut la `stoat/token` (sesiunea Community din care vine). O sesiune
 * de dinainte de 9 dec n-are rând la admin: lista se vede, dar fără „Acest dispozitiv”, iar „Ieși de pe toate
 * celelalte” răspunde 409 și după tokenul nou; omul iese și intră o dată și merge.
 *
 * ⚠️ Lista Stoat a sesiunilor („Sessions” din setările lor) rămâne neatinsă: arată doar sesiunile Community, fără site,
 * PC sau aplicație.
 */

const CALE = "/api/public/participant/dispozitive";

/** Forma din `admin/lib/dispozitiveLista.ts` (`RandDispozitiv`). */
type Dispozitiv = {
  cheie: string;
  fel: "site" | "telefon" | "pc" | "hub";
  descriere: string | null;
  mobil: boolean;
  oras: string | null;
  tara: string | null;
  ultimaFolosire: string | null;
  acesta: boolean;
};

type Stare =
  | { faza: "incarca" }
  | { faza: "eroare" }
  // `acum` = ora încărcării: „acum 3 ore” se socotește față de ea, ca textul să nu se schimbe singur sub ochii omului.
  | {
      faza: "gata";
      dispozitive: Dispozitiv[];
      communityIndisponibil: boolean;
      acum: number;
    };

const LIMBA = "ro";

/** „Chrome, Windows” → „Chrome pe Windows”. */
function descriereCitita(d: Dispozitiv) {
  const [browser, os] = (d.descriere ?? "").split(", ");
  return browser && os ? `${browser} pe ${os}` : d.descriere;
}

function nume(d: Dispozitiv) {
  const descriere = descriereCitita(d);
  if (d.fel === "telefon") return `Aplicația BBT, ${descriere ?? "telefon"}`;
  if (d.fel === "pc")
    return descriere
      ? `Aplicația BBT pentru PC, ${descriere}`
      : "Aplicația BBT pentru PC";
  if (d.fel === "hub")
    return descriere ? `Community, ${descriere}` : "Community";
  return descriere ?? "Browser necunoscut";
}

function loc(d: Dispozitiv) {
  if (d.oras) return d.oras;
  if (!d.tara) return null;
  try {
    return (
      new Intl.DisplayNames([LIMBA], { type: "region" }).of(d.tara) ?? d.tara
    );
  } catch {
    return d.tara;
  }
}

function cand(d: Dispozitiv, acum: number) {
  if (!d.ultimaFolosire) return null;
  const secunde = Math.round((Date.parse(d.ultimaFolosire) - acum) / 1000);
  if (Number.isNaN(secunde)) return null;
  if (secunde > -5 * 60) return "activ acum";
  const rtf = new Intl.RelativeTimeFormat(LIMBA, { numeric: "auto" });
  if (secunde > -3600) return rtf.format(Math.round(secunde / 60), "minute");
  if (secunde > -86400) return rtf.format(Math.round(secunde / 3600), "hour");
  return rtf.format(Math.round(secunde / 86400), "day");
}

function iconita(d: Dispozitiv) {
  if (d.fel === "hub") return "forum";
  return d.mobil ? "smartphone" : "laptop";
}

/** „2 dispozitive”, „20 de dispozitive”: cu „de” de la 20 în sus, ca pe site. */
const numarDispozitive = (n: number) =>
  `${n} ${n % 100 >= 1 && n % 100 < 20 ? "" : "de "}dispozitive`;

const NU_S_A_PUTUT = "Nu s-a putut. Încearcă din nou.";

export function DispozitiveleTale() {
  const sesiune = useSesiune();
  const { layout } = useDevice();
  const [stare, setStare] = createSignal<Stare>({ faza: "incarca" });
  const [ocupat, setOcupat] = createSignal<string | null>(null);
  const [eroareActiune, setEroareActiune] = createSignal<string | null>(null);
  const [confirmare, setConfirmare] = createSignal(false);

  async function incarca() {
    setStare({ faza: "incarca" });
    try {
      const r = await raspunsCont(sesiune(), CALE, { cache: "no-store" });
      const date = (await r.json()) as {
        dispozitive?: Dispozitiv[];
        communityIndisponibil?: boolean;
      };
      const lista = Array.isArray(date.dispozitive) ? date.dispozitive : [];
      // Rândul tău primul, oricum l-ar fi ordonat serverul.
      lista.sort((a, b) => Number(b.acesta) - Number(a.acesta));
      setStare({
        faza: "gata",
        dispozitive: lista,
        communityIndisponibil: date.communityIndisponibil === true,
        acum: Date.now(),
      });
    } catch {
      setStare({ faza: "eroare" });
    }
  }

  // După afișarea paginii: lista citește și Stoat, deci poate dura o secundă.
  onMount(() => void incarca());

  async function iesi(d: Dispozitiv) {
    setOcupat(d.cheie);
    setEroareActiune(null);
    try {
      await raspunsCont(sesiune(), `${CALE}/${encodeURIComponent(d.cheie)}`, {
        method: "DELETE",
      });
      scoate(d.cheie);
    } catch (e) {
      // 404 = deja ieșit (de pe alt dispozitiv, sau a expirat): rândul pleacă oricum.
      if (e instanceof EroareCont && e.status === 404) scoate(d.cheie);
      else setEroareActiune(NU_S_A_PUTUT);
    } finally {
      setOcupat(null);
    }
  }

  function scoate(cheie: string) {
    const s = stare();
    if (s.faza === "gata") {
      setStare({
        ...s,
        dispozitive: s.dispozitive.filter((x) => x.cheie !== cheie),
      });
    }
  }

  async function iesiDeCelelalte() {
    setConfirmare(false);
    setOcupat("celelalte");
    setEroareActiune(null);
    const trimite = () =>
      raspunsCont(sesiune(), `${CALE}/celelalte`, { method: "POST" });
    try {
      try {
        await trimite();
      } catch (e) {
        // 409 = tokenul de dinainte de schimbare nu spune de pe ce dispozitiv vine: cerem unul nou și reîncercăm o dată.
        if (!(e instanceof EroareCont && e.status === 409)) throw e;
        uitaTokenBbt();
        try {
          await trimite();
        } catch (e2) {
          // Tot 409: sesiunea Community e de dinainte de 9 dec 2026 și n-are rând în admin. Se repară la următoarea intrare.
          if (e2 instanceof EroareCont && e2.status === 409) {
            setEroareActiune(
              "Ca să poți face asta, ieși din cont și intră din nou aici.",
            );
            return;
          }
          throw e2;
        }
      }
      await incarca();
    } catch {
      setEroareActiune(NU_S_A_PUTUT);
    } finally {
      setOcupat(null);
    }
  }

  const lista = () => {
    const s = stare();
    return s.faza === "gata" ? s.dispozitive : [];
  };
  const acum = () => {
    const s = stare();
    return s.faza === "gata" ? s.acum : Date.now();
  };

  return (
    <Sectiune titlu="Dispozitivele tale">
      <p
        style={{
          margin: "0 0 6px",
          color: C.stins,
          "font-size": "14px",
          "line-height": "1.5",
        }}
      >
        Aici vezi unde ești conectat acum. Dacă nu recunoști un dispozitiv,
        apasă Ieși și schimbă-ți parola.
      </p>

      <Switch>
        <Match when={stare().faza === "incarca"}>
          <div aria-busy="true">
            <For each={[0, 1, 2]}>
              {() => (
                <div style={RAND}>
                  <div style={{ ...CUTIE_ICONITA, color: "transparent" }} />
                  <div
                    style={{
                      flex: 1,
                      display: "flex",
                      "flex-direction": "column",
                      gap: "8px",
                    }}
                  >
                    <div style={{ ...BARA_SCHELET, width: "60%" }} />
                    <div
                      style={{ ...BARA_SCHELET, width: "40%", height: "12px" }}
                    />
                  </div>
                </div>
              )}
            </For>
          </div>
        </Match>

        <Match when={stare().faza === "eroare"}>
          <div
            style={{
              ...RAND,
              "justify-content": "space-between",
              "flex-wrap": "wrap",
            }}
          >
            <span style={{ color: C.stins, "font-size": "14px" }}>
              Lista nu s-a încărcat.
            </span>
            <ButonMic piele="alb" onClick={() => void incarca()}>
              Încearcă din nou
            </ButonMic>
          </div>
        </Match>
      </Switch>

      <For each={lista()}>
        {(d) => {
          const subtitlu = () =>
            [loc(d), d.acesta ? null : cand(d, acum())]
              .filter(Boolean)
              .join(" · ");
          return (
            <div style={RAND}>
              <div style={CUTIE_ICONITA}>
                <Symbol size={20}>{iconita(d)}</Symbol>
              </div>
              <div style={{ flex: 1, "min-width": 0 }}>
                <p
                  style={{
                    ...UN_RAND,
                    margin: 0,
                    color: C.text,
                    "font-size": "16px",
                    "font-weight": 600,
                  }}
                >
                  {nume(d)}
                </p>
                <p
                  style={{
                    ...UN_RAND,
                    margin: "2px 0 0",
                    color: C.stins,
                    "font-size": "14px",
                  }}
                >
                  <Show when={d.acesta}>
                    <span style={{ color: C.verde, "font-weight": 600 }}>
                      Acest dispozitiv
                    </span>
                    <Show when={subtitlu()}> · </Show>
                  </Show>
                  {subtitlu()}
                </p>
              </div>
              <Show when={!d.acesta}>
                <ButonMic
                  piele="alb"
                  dezactivat={ocupat() !== null}
                  onClick={() => void iesi(d)}
                >
                  {ocupat() === d.cheie ? "Un moment…" : "Ieși"}
                </ButonMic>
              </Show>
            </div>
          );
        }}
      </For>

      <Show
        when={(() => {
          const s = stare();
          return s.faza === "gata" && s.communityIndisponibil;
        })()}
      >
        <p style={{ ...TEXT_JOS, color: C.stins }}>
          Community nu răspunde acum, așa că sesiunile de acolo lipsesc din
          listă.
        </p>
      </Show>

      <Show when={eroareActiune()}>
        <p role="alert" style={{ ...TEXT_JOS, color: C.rosu }}>
          {eroareActiune()}
        </p>
      </Show>

      <Show when={lista().length > 1}>
        <div
          style={{
            "padding-top": "14px",
            "border-top": `1px solid ${C.linie}`,
            "margin-top": "4px",
            display: "flex",
            "align-items": "center",
            "justify-content":
              layout() === "phone" ? "flex-end" : "space-between",
            gap: "12px",
          }}
        >
          <Show when={layout() !== "phone"}>
            <span style={{ ...TEXT_JOS, margin: 0 }}>
              {numarDispozitive(lista().length)}
            </span>
          </Show>
          <ButonMic
            lat={layout() === "phone"}
            dezactivat={ocupat() !== null}
            onClick={() => setConfirmare(true)}
          >
            {ocupat() === "celelalte"
              ? "Un moment…"
              : "Ieși de pe toate celelalte"}
          </ButonMic>
        </div>
      </Show>

      <Show when={confirmare()}>
        <Fereastra
          titlu="Ieși de pe toate celelalte"
          laInchidere={() => setConfirmare(false)}
          latime={400}
        >
          <p
            style={{
              margin: "0 0 18px",
              color: C.stins,
              "font-size": "16px",
              "line-height": "1.45",
            }}
          >
            Ieși de pe toate celelalte dispozitive? Rămâi conectat doar aici.
          </p>
          <div style={{ display: "flex", gap: "8px" }}>
            <Buton piele="alb" lat onClick={() => setConfirmare(false)}>
              Renunță
            </Buton>
            <Buton lat onClick={() => void iesiDeCelelalte()}>
              Ieși
            </Buton>
          </div>
        </Fereastra>
      </Show>
    </Sectiune>
  );
}

/**
 * Butonul mic al secțiunii. Nu `Buton mic` din `ui.tsx`: acela scrie la 13, sub pragul de 14 al textului din interfață.
 * Aceleași piei (negru plin, alb cu contur), 40 înălțime.
 */
function ButonMic(props: {
  children: JSX.Element;
  piele?: "negru" | "alb";
  lat?: boolean;
  dezactivat?: boolean;
  onClick: () => void;
}) {
  const alb = () => props.piele === "alb";
  return (
    <button
      type="button"
      disabled={props.dezactivat}
      onClick={() => props.onClick()}
      style={{
        display: "inline-flex",
        "align-items": "center",
        "justify-content": "center",
        "flex-shrink": 0,
        width: props.lat ? "100%" : undefined,
        height: "40px",
        padding: "0 16px",
        "box-sizing": "border-box",
        "border-radius": "999px",
        border: `1px solid ${alb() ? C.linie : C.negru}`,
        background: alb() ? C.fundal : C.negru,
        color: alb() ? C.text : C.peNegru,
        "font-family": "inherit",
        "font-size": "14px",
        "font-weight": 700,
        "white-space": "nowrap",
        cursor: props.dezactivat ? "default" : "pointer",
        opacity: props.dezactivat ? 0.6 : 1,
      }}
    >
      {props.children}
    </button>
  );
}

const RAND: JSX.CSSProperties = {
  display: "flex",
  "align-items": "center",
  gap: "12px",
  padding: "12px 0",
  "border-top": `1px solid ${C.linie}`,
};

const CUTIE_ICONITA: JSX.CSSProperties = {
  width: "40px",
  height: "40px",
  "flex-shrink": 0,
  display: "flex",
  "align-items": "center",
  "justify-content": "center",
  "border-radius": "12px",
  background: C.fundal,
  color: C.text,
};

const BARA_SCHELET: JSX.CSSProperties = {
  height: "14px",
  "border-radius": "6px",
  background: C.fundal,
};

const UN_RAND: JSX.CSSProperties = {
  overflow: "hidden",
  "text-overflow": "ellipsis",
  "white-space": "nowrap",
};

const TEXT_JOS: JSX.CSSProperties = {
  margin: 0,
  padding: "12px 0 0",
  "border-top": `1px solid ${C.linie}`,
  "font-size": "14px",
  "line-height": "1.5",
};
