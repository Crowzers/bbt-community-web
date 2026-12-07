import { Show } from "solid-js";

import { useDevice } from "@revolt/common";
import { useLocation } from "@revolt/routing";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { C } from "../cont/ui";
import { PlicVinyl } from "../PlicVinyl";
import { UN_RAND } from "../telefon";

import { comuta, inainte, inchideMuzica, muzica, sari } from "./player";

/**
 * BBT: bara mică de redare (7 dec 2026), vizibilă pe orice pagină cât e o piesă încărcată în playerul comun (`player.ts`):
 * coperta, titlul, play / pauză, următoarea și X. Fără ea, muzica pornită într-o pagină ar cânta mai departe fără niciun buton
 * de oprit, motivul pentru care până acum fiecare pagină își oprea piesa la ieșire.
 *
 * Stă sub tot conținutul, în coloana aplicației (`Interface.tsx`), nu plutind peste el: așa nu acoperă bara de scris din canal
 * și nici lista de membri. Pe telefon dispare cât e tastatura sus (`bbt-tastatura`, `raspuns.css`).
 *
 * În „Piesele mele” nu se arată: pagina are playerul ei mare, cu aceleași comenzi, legat de același player.
 */
export function BaraMuzica() {
  const location = useLocation();
  const { layout } = useDevice();
  const telefon = () => layout() === "phone";
  const peAlta = () => !location.pathname.startsWith("/cont/piese");

  const parte = () => {
    const l = muzica.lungime();
    return l > 0 ? Math.min(1, muzica.pozitie() / l) : 0;
  };

  return (
    <Show when={peAlta() && muzica.curenta()}>
      {(p) => (
        <div
          class="bbt-bara-muzica"
          style={{
            "flex-shrink": 0,
            ...(telefon()
              ? {
                  "border-top": `1px solid ${C.linie}`,
                  background: C.fundal,
                  "padding-bottom": "env(safe-area-inset-bottom)",
                }
              : {
                  // Marginea comună din 25e: Layout-ul de deasupra are deja marginea lui de jos.
                  padding: "0 var(--bbt-margine) var(--bbt-margine)",
                }),
          }}
        >
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              background: C.fundal,
              ...(telefon() ? {} : { "border-radius": "20px" }),
            }}
          >
            {/* Progresul, sus pe bară. Apăsat = sari acolo în piesă. */}
            <div
              role="slider"
              aria-label="Sari în piesă"
              aria-valuemin={0}
              aria-valuemax={Math.round(muzica.lungime())}
              aria-valuenow={Math.round(muzica.pozitie())}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                if (muzica.lungime() > 0)
                  sari(((e.clientX - r.left) / r.width) * muzica.lungime());
              }}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: "8px",
                cursor: "pointer",
                "z-index": 1,
              }}
            >
              <div style={{ height: "3px", background: C.linie }}>
                <div
                  style={{
                    height: "3px",
                    width: `${parte() * 100}%`,
                    background: C.negru,
                  }}
                />
              </div>
            </div>

            <div
              style={{
                display: "flex",
                "align-items": "center",
                gap: "12px",
                padding: telefon() ? "9px 8px 6px 12px" : "10px 12px 8px 14px",
              }}
            >
              <PlicVinyl id={p().id} coperta={p().coperta} marime={44} />
              <div style={{ flex: 1, "min-width": 0 }}>
                <div
                  style={{
                    ...UN_RAND,
                    color: C.text,
                    "font-size": "15px",
                    "font-weight": 700,
                  }}
                >
                  {p().titlu}
                </div>
                <div
                  style={{
                    ...UN_RAND,
                    color: muzica.aPicat() ? C.rosu : C.stins,
                    "font-size": "13px",
                  }}
                >
                  {muzica.aPicat()
                    ? "Piesa nu pornește acum."
                    : (p().sursa ?? "BBT")}
                </div>
              </div>
              <button
                type="button"
                class="bbt-moale"
                aria-label={muzica.canta() ? "Pauză" : "Ascultă"}
                onClick={comuta}
                style={{
                  width: "40px",
                  height: "40px",
                  "flex-shrink": 0,
                  display: "flex",
                  "align-items": "center",
                  "justify-content": "center",
                  border: 0,
                  "border-radius": "50%",
                  background: C.negru,
                  color: C.peNegru,
                  cursor: "pointer",
                  opacity: muzica.seIncarca() ? 0.6 : 1,
                }}
              >
                <Symbol size={18}>
                  {muzica.canta() ? "pause" : "play_arrow"}
                </Symbol>
              </button>
              <ButonBara eticheta="Piesa următoare" laApasare={inainte}>
                skip_next
              </ButonBara>
              <ButonBara eticheta="Închide playerul" laApasare={inchideMuzica}>
                close
              </ButonBara>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}

function ButonBara(props: {
  eticheta: string;
  laApasare: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      class="bbt-moale"
      title={props.eticheta}
      aria-label={props.eticheta}
      onClick={() => props.laApasare()}
      style={{
        width: "40px",
        height: "40px",
        "flex-shrink": 0,
        display: "flex",
        "align-items": "center",
        "justify-content": "center",
        padding: 0,
        border: 0,
        background: "transparent",
        color: C.text,
        cursor: "pointer",
      }}
    >
      <Symbol size={20}>{props.children}</Symbol>
    </button>
  );
}
