import { For, Show, createMemo, createSignal } from "solid-js";

import { useQuery } from "@tanstack/solid-query";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { cerereCont } from "../../tokenBbt";
import { useSesiune } from "../date";
import { Buton, C, Card } from "../ui";

import { butonMic } from "./DecupajPatrat";
import {
  type OmTabara,
  Bulina,
  CAMP,
  faraDiacritice,
  numeScena,
} from "./IncarcaPiesaSesiunii";

const TITLU_MAXIM = 80;

type OmExtra = OmTabara & { executiv: boolean };

interface RaspunsSesiuniExtra {
  poateCrea: boolean;
  motiv: string | null;
  oameni: OmExtra[];
}

/**
 * BBT: „Sesiune extra” (6 dec 2026, userul: „uneori se mai fac sesiuni în plus și se fac piese în plus custom, putem lăsa
 * producătorii executivi să creeze sesiuni extra?”). Design: `admin/docs/plans/2026-12-06-sesiuni-extra-design.md`.
 * Comportamentul e al site-ului (`website/src/app/[limba]/my-camp/[id]/SesiuneExtra.tsx`); codul e scris aici de la zero.
 *
 * Butonul apare doar când adminul spune `poateCrea` (executiv la tabără, în fereastra pieselor): regula stă pe server, ca
 * site-ul, aplicația și hub-ul să n-o copieze. Doar oamenii, fără studio și fără oră (decizia userului); numele e opțional.
 * Sesiunea apare imediat, fără aprobare, iar piesa se urcă apoi pe cardul ei, ca la orice sesiune.
 */
export function SesiuneExtra(props: { campId: string; laCreata: () => void }) {
  const sesiune = useSesiune();
  // O eroare sau `poateCrea: false` = fără buton: un participant n-are ce face cu el, iar o cerere picată nu merită un mesaj.
  const date = useQuery(() => ({
    queryKey: ["bbt-tabara", props.campId, "sesiuni-extra"],
    queryFn: () =>
      cerereCont<RaspunsSesiuniExtra>(
        sesiune(),
        `/api/public/camps/${props.campId}/sesiuni-extra`,
      ),
    retry: 1,
  }));
  const oameni = () => (date.data?.poateCrea ? (date.data.oameni ?? []) : null);

  const [deschis, setDeschis] = createSignal(false);
  const [titlu, setTitlu] = createSignal("");
  const [alesi, setAlesi] = createSignal<string[]>([]);
  const [cautare, setCautare] = createSignal("");
  const [lista, setLista] = createSignal(false);
  const [eroare, setEroare] = createSignal("");
  const [trimite, setTrimite] = createSignal(false);

  const dupaId = createMemo(
    () => new Map((oameni() ?? []).map((o) => [o.id, o])),
  );
  const gasiti = createMemo(() => {
    const q = faraDiacritice(cautare().trim());
    if (!q) return [];
    return (oameni() ?? [])
      .filter(
        (o) =>
          faraDiacritice(numeScena(o)).includes(q) ||
          faraDiacritice(o.numeComplet).includes(q),
      )
      .slice(0, 8);
  });

  const comuta = (id: string) =>
    setAlesi((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  function inchide() {
    setDeschis(false);
    setTitlu("");
    setAlesi([]);
    setCautare("");
    setEroare("");
  }

  async function creeaza() {
    if (trimite()) return;
    setTrimite(true);
    setEroare("");
    try {
      await cerereCont(
        sesiune(),
        `/api/public/camps/${props.campId}/sesiuni-extra`,
        {
          method: "POST",
          body: JSON.stringify({
            titlu: titlu().trim() || undefined,
            oameni: alesi(),
          }),
        },
      );
      inchide();
      props.laCreata();
    } catch (err) {
      // Serverul trimite motivul în română în `error`; restul (rețeaua, răspunsul fără motiv) primește textul nostru.
      setEroare(
        err instanceof Error &&
          err.message &&
          err.message !== "Cererea n-a mers." &&
          err.name !== "TypeError"
          ? err.message
          : "Sesiunea n-a putut fi creată. Încearcă din nou.",
      );
    } finally {
      setTrimite(false);
    }
  }

  return (
    <Show when={oameni()}>
      <Show
        when={deschis()}
        fallback={
          // Negru, nu roz (decizia din 6 dec 2026): rozul rămâne al încărcării piesei de pe carduri.
          <div style={{ display: "flex", "justify-content": "flex-end" }}>
            <button
              type="button"
              onClick={() => setDeschis(true)}
              style={butonMic("negru")}
            >
              <Symbol size={18}>add</Symbol>
              Sesiune extra
            </button>
          </div>
        }
      >
        <Card
          style={{
            padding: "20px",
            display: "flex",
            "flex-direction": "column",
            gap: "18px",
            // Lista de căutare iese din card; `Card` taie altfel tot ce trece de margine.
            overflow: "visible",
          }}
        >
          <div>
            <p
              style={{
                margin: 0,
                color: C.text,
                "font-size": "20px",
                "font-weight": 700,
              }}
            >
              Sesiune extra
            </p>
            <p
              style={{ margin: "6px 0 0", color: C.text, "font-size": "16px" }}
            >
              Pentru o piesă lucrată în afara programului. Apare imediat la cei
              pe care îi treci aici, iar piesa o urci apoi pe cardul ei.
            </p>
          </div>

          <label style={{ display: "block" }}>
            <span style={ETICHETA}>Nume (opțional)</span>
            <input
              type="text"
              value={titlu()}
              onInput={(e) => setTitlu(e.currentTarget.value)}
              placeholder="ex. Piesa de la foc"
              maxLength={TITLU_MAXIM}
              style={CAMP}
            />
          </label>

          <div>
            <span style={ETICHETA}>Cine a fost în sesiune</span>
            <div
              style={{
                display: "flex",
                "flex-wrap": "wrap",
                gap: "6px",
                "margin-bottom": "10px",
              }}
            >
              {/* Cel care o creează e mereu în ea: serverul îl pune singur, deci aici doar se vede, fără X. */}
              <span
                style={{
                  ...PASTILA,
                  padding: "4px 12px 4px 4px",
                  background: C.fundal,
                }}
              >
                <span
                  style={{
                    width: "26px",
                    height: "26px",
                    "border-radius": "50%",
                    display: "flex",
                    "align-items": "center",
                    "justify-content": "center",
                    background: C.galben,
                    // Doar majuscule, deci 12 e voie.
                    "font-size": "12px",
                    "font-weight": 700,
                  }}
                >
                  TU
                </span>
                Tu
              </span>
              <For each={alesi()}>
                {(id) => (
                  <Show when={dupaId().get(id)}>
                    {(om) => (
                      <span
                        style={{
                          ...PASTILA,
                          padding: "4px 6px 4px 4px",
                          background: C.lilaDeschis,
                        }}
                      >
                        <Bulina om={om()} />
                        {numeScena(om())}
                        <Show when={om().executiv}>
                          <span style={{ color: C.stins, "font-weight": 400 }}>
                            Prod. executiv
                          </span>
                        </Show>
                        <button
                          type="button"
                          onClick={() => comuta(id)}
                          aria-label={`Scoate-l pe ${numeScena(om())}`}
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
                      </span>
                    )}
                  </Show>
                )}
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
                placeholder="Caută după numele de scenă"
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
                        Nimeni din tabără cu numele ăsta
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
                            comuta(o.id);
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
                          <Show
                            when={alesi().includes(o.id)}
                            fallback={
                              <Show when={o.executiv}>
                                <span
                                  style={{
                                    color: C.stins,
                                    "font-size": "14px",
                                    "flex-shrink": 0,
                                  }}
                                >
                                  Prod. executiv
                                </span>
                              </Show>
                            }
                          >
                            <span
                              style={{
                                color: C.stins,
                                "font-size": "14px",
                                "font-weight": 600,
                                "flex-shrink": 0,
                              }}
                            >
                              Adăugat
                            </span>
                          </Show>
                        </button>
                      )}
                    </For>
                  </Show>
                </div>
              </Show>
            </div>
            <p
              style={{ margin: "8px 0 0", color: C.stins, "font-size": "14px" }}
            >
              Producătorii executivi pe care îi treci pot urca și ei piesa.
            </p>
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
            <Buton piele="roz" onClick={creeaza} dezactivat={trimite()}>
              {trimite() ? "Se creează…" : "Creează sesiunea"}
            </Buton>
            <Buton piele="alb" onClick={inchide}>
              Anulează
            </Buton>
          </div>
        </Card>
      </Show>
    </Show>
  );
}

/** Eticheta unui câmp: 14/600, fără majuscule, ca pe site („Nume (opțional)”). */
const ETICHETA = {
  display: "block",
  "margin-bottom": "6px",
  color: C.text,
  "font-size": "14px",
  "font-weight": 600,
} as const;

const PASTILA = {
  display: "inline-flex",
  "align-items": "center",
  gap: "8px",
  "border-radius": "999px",
  color: C.negru,
  "font-size": "14px",
  "font-weight": 600,
} as const;
