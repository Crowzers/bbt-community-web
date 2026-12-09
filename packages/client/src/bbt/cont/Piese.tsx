import { For, JSX, Show, createMemo, createSignal } from "solid-js";

import { useQuery, useQueryClient } from "@tanstack/solid-query";

import { useDevice } from "@revolt/common";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  type PiesaRedata,
  apasa as apasaPiesa,
  ascultaTot,
  comuta,
  comutaAmestecarea,
  comutaRepetarea,
  comutaSunetul,
  inainte,
  inapoi,
  muzica,
  sari,
  schimbaVolumul,
} from "../muzica/player";
import { PlicVinyl } from "../PlicVinyl";
import { UN_RAND } from "../telefon";
import { cerereCont } from "../tokenBbt";

import { useSesiune } from "./date";
import { ButonDescarcaPiesa } from "./ButonDescarcaPiesa";
import { Buton, C, Incarcare, Mesaj, StareGoala, TitluPagina } from "./ui";

type PiesaMea = {
  id: string;
  title: string;
  url: string;
  coverUrl?: string | null;
  /** Secunde, când se știe. */
  duration?: number | null;
  /** Nu apare pe profilul MEU: ascunsă de mine sau cu totul (9 dec 2026, ascunderea e pe om). */
  ascunsa?: boolean;
  /** Sunt printre autori, deci o am pe profil și o pot ascunde. Lipsă = admin de dinainte = da. */
  autor?: boolean;
  camp?: { nume: string; imgUrl?: string | null } | null;
  challenge?: { titlu: string } | null;
  /** Volumul egalat (6 dec 2026): factorul 0,2-1 al piesei, vezi `volumEgalat.ts`. Lipsă = 1 (admin vechi). */
  corectieVolum?: number | null;
  /** Adresa semnată care expiră și biletul care cere alta (8 dec 2026), vezi `muzica/adresaPiesa.ts`. */
  urlExpiraLa?: string | null;
  biletRedare?: string | null;
};

/** „3:07". */
function durata(secunde: number) {
  const s = Math.max(0, Math.round(secunde));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Piesa, cum o vrea playerul comun (`muzica/player.ts`). */
const redata = (p: PiesaMea): PiesaRedata => ({
  id: p.id,
  titlu: p.title,
  url: p.url,
  coperta: p.coverUrl,
  durata: p.duration,
  sursa: p.camp?.nume ?? p.challenge?.titlu ?? null,
  corectieVolum: p.corectieVolum,
  urlExpiraLa: p.urlExpiraLa,
  biletRedare: p.biletRedare,
});

/**
 * Toate piesele omului: urcate de el sau cu el creditat, inclusiv cele ascunse de pe profilul public. Aceeași rută ca selectorul
 * de piese de pe site.
 */
export function usePiese() {
  const sesiune = useSesiune();
  return useQuery(() => ({
    queryKey: ["bbt-piesele-mele"],
    enabled: Boolean(sesiune()),
    retry: 1,
    queryFn: async () => {
      const r = await cerereCont<{ piese?: PiesaMea[] }>(
        sesiune(),
        "/api/public/participant/piesele-mele",
      );
      return (r.piese ?? []).filter((p) => p.url);
    },
  }));
}

/**
 * BBT: „Piesele mele", ca în aplicație (`mobil/src/app/piese.tsx`, cererea userului, 1 nov 2026): rânduri cu plic de vinyl, un apăsat =
 * cântă, „Ascultă tot" și playerul de jos, cu bara de progres. Trece singur la piesa următoare. Până atunci, câte un `<audio>`
 * al browserului pe fiecare card, care puteau cânta toate odată.
 *
 * Playerul are comenzile de la Spotify (cererea userului, 1 nov 2026): amestecare, înapoi, înainte, repetare și volum. Volumul e
 * doar pe desktop și tabletă: pe telefon îl dau butoanele aparatului, iar iOS ignoră oricum `volume`.
 *
 * Playerul e cel comun al hub-ului (`muzica/player.ts`, 7 dec 2026): muzica pornită aici cântă mai departe după ieșirea din
 * pagină și după Back, cu bara mică de jos (`muzica/BaraMuzica.tsx`) ca buton de oprit. Până pe 7 dec `Audio`-ul era al paginii
 * și se oprea la ieșire. Aici bara mică nu se arată: playerul mare de jos e același player, cu toate comenzile.
 */
export function Piese() {
  const piese = usePiese();
  const { layout } = useDevice();
  const [eroareDescarcare, setEroareDescarcare] = createSignal<string | null>(null);

  // Lista de pe ecran, pentru playerul comun: din ea vine „următoarea” piesă.
  const deCantat = createMemo(() => (piese.data ?? []).map(redata));
  const apasa = (p: PiesaMea) =>
    apasaPiesa(deCantat().find((x) => x.id === p.id) ?? redata(p), deCantat());
  const curenta = muzica.curenta;
  const canta = muzica.canta;

  return (
    <>
      <TitluPagina
        dreapta={
          <Show when={piese.data?.length}>
            <Buton mic onClick={() => ascultaTot(deCantat())}>
              <Symbol size={16}>play_arrow</Symbol> Ascultă tot
            </Buton>
          </Show>
        }
      >
        Piesele mele
      </TitluPagina>
      <Show when={piese.isError}>
        <Mesaj fel="eroare">Piesele nu se încarcă acum.</Mesaj>
      </Show>
      <Show when={muzica.aPicat()}>
        <Mesaj fel="eroare">Piesa nu pornește acum. Încearcă alta.</Mesaj>
      </Show>
      <Show when={eroareDescarcare()}>
        <Mesaj fel="eroare">{eroareDescarcare()}</Mesaj>
      </Show>
      <Show when={!piese.isLoading} fallback={<Incarcare />}>
        <Show
          when={piese.data?.length || piese.isError}
          fallback={
            <StareGoala
              titlu="Încă nicio piesă"
              text="Piesele urcate la tabere sau în challenge-uri, de tine sau cu tine creditat, apar aici."
            />
          }
        >
          <div
            style={{
              display: "flex",
              "flex-direction": "column",
              gap: "8px",
              "margin-bottom": "12px",
            }}
          >
            <For each={piese.data}>
              {(p) => (
                // Toate piesele de aici sunt ale omului (lista vine filtrată pe autori), deci „Download” stă pe fiecare.
                // Sub rând, nu în el: rândul e el însuși un buton, iar un buton în buton nu e HTML valid.
                // Card cu bara de jos (9 dec 2026, varianta A din `reports/piesele-mele-rand-schite.html`, userul: „buton
                // de download în stânga de public”, apoi „să încapă cumva toate frumos în chenar”): „Download” în stânga,
                // „Public” în dreapta, sub o linie subțire, pe toată lățimea cardului. Ca pe site și în aplicație.
                <div
                  style={{
                    border: `1px solid ${C.linie}`,
                    "border-radius": "16px",
                    overflow: "hidden",
                    padding: "4px",
                  }}
                >
                  <RandPiesa
                    piesa={p}
                    activa={curenta()?.id === p.id}
                    canta={curenta()?.id === p.id && canta()}
                    laApasare={() => apasa(p)}
                  />
                  <div
                    style={{
                      display: "flex",
                      "align-items": "center",
                      "justify-content": "space-between",
                      gap: "16px",
                      margin: "4px -4px -4px",
                      padding: "10px 16px",
                      "border-top": `1px solid ${C.linie}`,
                    }}
                  >
                    <ButonDescarcaPiesa songId={p.id} laEroare={setEroareDescarcare} />
                    <Show when={p.autor !== false}>
                      <ButonPeProfil piesa={p} laEroare={setEroareDescarcare} />
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>

      <Show when={curenta()}>
        {(p) => (
          <div
            style={{
              // Jos de tot, oricât de scurtă e lista (`.bbt-pagina-piese` din `raspuns.css`), cererea userului, 1 nov 2026.
              position: "sticky",
              bottom: 0,
              display: "grid",
              "grid-template-columns":
                layout() === "phone"
                  ? "minmax(0, 1fr)"
                  : "minmax(0, 1fr) minmax(0, 1.6fr) minmax(0, 1fr)",
              "flex-shrink": 0,
              "align-items": "center",
              gap: "8px 16px",
              "margin-top": "auto",
              padding: "10px 14px",
              "border-radius": "20px",
              background: C.foaie,
            }}
          >
            <div
              style={{
                display: "flex",
                "align-items": "center",
                gap: "12px",
                "min-width": 0,
              }}
            >
              <PlicVinyl id={p().id} coperta={p().coperta} marime={56} />
              <div style={{ "min-width": 0 }}>
                <div style={{ ...UN_RAND, "font-size": "15px", "font-weight": 700 }}>
                  {p().titlu}
                </div>
                <div style={{ ...UN_RAND, color: C.stins, "font-size": "13px" }}>
                  {p().sursa ?? "BBT"}
                </div>
              </div>
            </div>

            <div style={{ "min-width": 0 }}>
              <div
                style={{
                  display: "flex",
                  "align-items": "center",
                  "justify-content": "center",
                  gap: "6px",
                }}
              >
                <Comanda
                  eticheta="Amestecă"
                  activa={muzica.amestecat()}
                  laApasare={comutaAmestecarea}
                >
                  shuffle
                </Comanda>
                <Comanda eticheta="Piesa de dinainte" laApasare={inapoi}>
                  skip_previous
                </Comanda>
                <button
                  type="button"
                  class="bbt-moale"
                  aria-label={canta() ? "Pauză" : "Ascultă"}
                  onClick={comuta}
                  style={{
                    width: "44px",
                    height: "44px",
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
                  <Symbol size={18}>{canta() ? "pause" : "play_arrow"}</Symbol>
                </button>
                <Comanda eticheta="Piesa următoare" laApasare={inainte}>
                  skip_next
                </Comanda>
                <Comanda
                  eticheta={
                    muzica.repeta() === "una"
                      ? "Repetă piesa"
                      : muzica.repeta() === "tot"
                        ? "Repetă lista"
                        : "Repetă"
                  }
                  activa={muzica.repeta() !== "nu"}
                  laApasare={comutaRepetarea}
                >
                  {muzica.repeta() === "una" ? "repeat_one" : "repeat"}
                </Comanda>
              </div>
              <div
                style={{
                  display: "flex",
                  "align-items": "center",
                  gap: "8px",
                  "margin-top": "2px",
                }}
              >
                <Timp>{durata(muzica.pozitie())}</Timp>
                <input
                  type="range"
                  aria-label="Sari în piesă"
                  min="0"
                  max={muzica.lungime() || 1}
                  step="1"
                  value={muzica.pozitie()}
                  onInput={(e) => sari(Number(e.currentTarget.value))}
                  style={GLISOR}
                />
                <Timp>
                  {muzica.lungime() > 0 ? durata(muzica.lungime()) : "-:--"}
                </Timp>
              </div>
            </div>

            <Show when={layout() !== "phone"}>
              <div
                style={{
                  display: "flex",
                  "align-items": "center",
                  "justify-content": "flex-end",
                  gap: "4px",
                  "min-width": 0,
                }}
              >
                <Comanda
                  eticheta={
                    muzica.mut() ? "Pornește sunetul" : "Oprește sunetul"
                  }
                  laApasare={comutaSunetul}
                >
                  {muzica.mut() || muzica.volum() === 0
                    ? "volume_off"
                    : "volume_up"}
                </Comanda>
                <input
                  type="range"
                  aria-label="Volum"
                  min="0"
                  max="1"
                  step="0.01"
                  value={muzica.mut() ? 0 : muzica.volum()}
                  onInput={(e) => schimbaVolumul(Number(e.currentTarget.value))}
                  style={{ ...GLISOR, flex: "0 1 120px" }}
                />
              </div>
            </Show>
          </div>
        )}
      </Show>
    </>
  );
}

const GLISOR: JSX.CSSProperties = {
  flex: 1,
  "min-width": 0,
  margin: 0,
  "accent-color": C.negru,
  cursor: "pointer",
};

function Timp(props: { children: string }) {
  return (
    <span
      style={{
        "flex-shrink": 0,
        "min-width": "36px",
        color: C.stins,
        "font-size": "14px",
        "font-variant-numeric": "tabular-nums",
        "text-align": "center",
      }}
    >
      {props.children}
    </span>
  );
}

/** O comandă din player. Pornită, e neagră cu un punct dedesubt, ca la Spotify. */
function Comanda(props: {
  eticheta: string;
  activa?: boolean;
  laApasare: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      class="bbt-moale"
      title={props.eticheta}
      aria-label={props.eticheta}
      aria-pressed={props.activa === undefined ? undefined : props.activa}
      onClick={() => props.laApasare()}
      style={{
        position: "relative",
        width: "40px",
        height: "40px",
        "flex-shrink": 0,
        display: "flex",
        "align-items": "center",
        "justify-content": "center",
        padding: 0,
        border: 0,
        background: "transparent",
        color: props.activa === false ? C.stins : C.text,
        cursor: "pointer",
      }}
    >
      <Symbol size={20}>{props.children}</Symbol>
      <Show when={props.activa}>
        <span
          style={{
            position: "absolute",
            bottom: "4px",
            width: "4px",
            height: "4px",
            "border-radius": "2px",
            background: C.negru,
          }}
        />
      </Show>
    </button>
  );
}

function RandPiesa(props: {
  piesa: PiesaMea;
  activa: boolean;
  canta: boolean;
  laApasare: () => void;
}) {
  const detalii = () =>
    [
      props.piesa.camp?.nume ?? props.piesa.challenge?.titlu,
      props.piesa.duration ? durata(props.piesa.duration) : null,
      // Starea de pe profil o spune comutatorul de dedesubt (9 dec 2026), deci rândul nu o mai repetă.
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <button
      type="button"
      aria-label={`${props.canta ? "Pauză" : "Ascultă"}: ${props.piesa.title}`}
      onClick={() => props.laApasare()}
      style={{
        display: "flex",
        "align-items": "center",
        gap: "12px",
        width: "100%",
        padding: "8px 12px",
        "box-sizing": "border-box",
        border: 0,
        "border-radius": "20px",
        background: props.activa ? C.rozDeschis : "transparent",
        color: C.text,
        "font-family": "inherit",
        "text-align": "left",
        cursor: "pointer",
      }}
    >
      <PlicVinyl
        id={props.piesa.id}
        coperta={props.piesa.coverUrl}
        marime={52}
      />
      <span style={{ flex: 1, "min-width": 0 }}>
        <span
          style={{
            ...UN_RAND,
            display: "block",
            "font-size": "16px",
            "font-weight": 700,
          }}
        >
          {props.piesa.title}
        </span>
        <Show when={detalii()}>
          <span
            style={{
              ...UN_RAND,
              display: "block",
              "margin-top": "2px",
              color: C.stins,
              "font-size": "14px",
            }}
          >
            {detalii()}
          </span>
        </Show>
      </span>
      <span
        style={{
          width: "38px",
          height: "38px",
          "flex-shrink": 0,
          display: "flex",
          "align-items": "center",
          "justify-content": "center",
          "border-radius": "50%",
          background: props.activa ? C.negru : C.foaie,
          color: props.activa ? C.peNegru : C.text,
        }}
      >
        <Symbol size={18}>{props.canta ? "pause" : "play_arrow"}</Symbol>
      </span>
    </button>
  );
}

/**
 * Comutatorul „Public / Nepublic” (9 dec 2026, userul: „toggle cu public nepublic”, „să aibă sens doar pentru profilul
 * lor. Altul dacă vrea să fie publică, să fie publică”): aici, nu în pagina taberei, și doar pentru profilul TĂU
 * (`admin/lib/piesaPeProfil.ts`), ca pe site și în aplicație. Același aspect ca „Pe profilul tău” de la încărcare
 * (`tabara/IncarcaPiesaSesiunii.tsx`). Sub rând, în dreapta lui „Download”. Optimist, se revine dacă serverul refuză.
 */
function ButonPeProfil(props: { piesa: PiesaMea; laEroare: (mesaj: string | null) => void }) {
  const sesiune = useSesiune();
  const qc = useQueryClient();
  const publica = () => !props.piesa.ascunsa;
  const pune = (ascunsa: boolean) =>
    qc.setQueryData<PiesaMea[]>(["bbt-piesele-mele"], (l) =>
      l?.map((x) => (x.id === props.piesa.id ? { ...x, ascunsa } : x)),
    );
  async function comuta() {
    const nou = !props.piesa.ascunsa;
    pune(nou);
    try {
      await cerereCont(sesiune(), `/api/public/songs/${props.piesa.id}`, {
        method: "PATCH",
        body: JSON.stringify({ ascunsa: nou }),
      });
    } catch {
      pune(!nou);
      props.laEroare("N-a mers. Încearcă din nou.");
    }
  }
  return (
    <div
      title={publica() ? "Piesa apare pe profilul tău" : "Piesa nu apare pe profilul tău"}
      style={{
        display: "flex",
        "align-items": "center",
        gap: "10px",
      }}
    >
      <span
        style={{
          color: publica() ? C.text : C.stins,
          "font-size": "14px",
          "font-weight": 600,
        }}
      >
        {publica() ? "Public" : "Nepublic"}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={publica()}
        aria-label="Piesa e publică pe profilul tău"
        onClick={comuta}
        style={{
          position: "relative",
          width: "48px",
          height: "28px",
          "flex-shrink": 0,
          "border-radius": "999px",
          border: 0,
          cursor: "pointer",
          background: publica() ? C.negru : "#BBBBBB",
          transition: "background 120ms",
        }}
      >
        <span
          style={{
            position: "absolute",
            top: "3px",
            left: publica() ? "23px" : "3px",
            width: "22px",
            height: "22px",
            "border-radius": "50%",
            background: "#FFFFFF",
            transition: "left 120ms",
          }}
        />
      </button>
    </div>
  );
}
