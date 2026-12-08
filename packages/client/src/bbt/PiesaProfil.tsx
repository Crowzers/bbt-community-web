import { Show, createEffect, createSignal, onCleanup } from "solid-js";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { oSinguraPiesa } from "./cont/tabara/redareUnica";
import { C } from "./cont/ui";
import {
  adresaNoua,
  caleaFisierului,
  expiraCurand,
} from "./muzica/adresaPiesa";
import { formateazaDurata } from "./vocal/nume";
import { volumAuzit } from "./volumEgalat";

export type UltimaPiesa = {
  id: string;
  titlu: string;
  url: string;
  copertaUrl: string | null;
  durata: number | null;
  sursa: string | null;
  /** Volumul egalat (6 dec 2026): factorul 0,2-1 al piesei, vezi `volumEgalat.ts`. Lipsă = 1 (admin vechi). */
  corectieVolum?: number | null;
  /** Adresa semnată care expiră și biletul care cere alta (8 dec 2026), vezi `muzica/adresaPiesa.ts`. */
  urlExpiraLa?: string | null;
  biletRedare?: string | null;
};

/**
 * Ultima piesă a omului din mini-profil, ca `mobil/src/fir/PiesaProfil.tsx`: playerul dedesubt și „+n" spre profilul
 * complet, unde stă restul.
 *
 * ⚠️ Muzica se oprește când se închide cardul, ca în aplicație: piesa de aici e doar o ascultare scurtă, nu trece prin
 * playerul comun (`muzica/player.ts`) și nici prin bara lui. Înscrisă în `redareUnica.ts` (7 dec 2026): pornită, pune pe pauză
 * piesa din playerul comun, care acum cântă pe orice pagină.
 */
export function PiesaProfil(props: {
  piesa: UltimaPiesa;
  total: number;
  profilUrl: string;
}) {
  const [canta, setCanta] = createSignal(false);
  const [pozitie, setPozitie] = createSignal(0);
  const [durata, setDurata] = createSignal(0);
  let audio!: HTMLAudioElement;
  /* Adresa nouă (8 dec 2026, piesele în bucketul privat): cardul poate sta deschis peste ora cât ține adresa semnată. La
     play pe o adresă moartă sau la eroare se cere una nouă, de la aceeași secundă, cel mult o dată pe minut (o eroare care
     se repetă imediat e a fișierului, nu a adresei).
     ⚠️ `src` NU e legat reactiv de `props.piesa.url`: profilul se reîncarcă la revenirea în fereastră și aduce aceeași piesă
     semnată altfel, iar `<audio>` s-ar fi reîncărcat, oprind piesa în mijloc. Se schimbă doar la alt fișier (altă cale). */
  let adresaNouaLa: string | undefined;
  let ultimaIncercare = 0;
  let caleIncarcata = "";

  createEffect(() => {
    const url = props.piesa.url;
    if (caleaFisierului(url) === caleIncarcata) return;
    caleIncarcata = caleaFisierului(url);
    adresaNouaLa = undefined;
    ultimaIncercare = 0;
    audio.src = url;
  });

  async function peAdresaNoua(cantaDupa: boolean) {
    const acum = Date.now();
    if (acum - ultimaIncercare < 60_000 || !props.piesa.biletRedare)
      return false;
    ultimaIncercare = acum;
    const id = props.piesa.id;
    const n = await adresaNoua(id, props.piesa.biletRedare);
    if (!n || props.piesa.id !== id) return false;
    const pozitieVeche = audio.currentTime;
    adresaNouaLa = n.urlExpiraLa ?? undefined;
    audio.src = n.url;
    if (pozitieVeche > 0) audio.currentTime = pozitieVeche;
    if (cantaDupa) void audio.play().catch(() => {});
    return true;
  }

  function reda() {
    const expira = adresaNouaLa ? { urlExpiraLa: adresaNouaLa } : props.piesa;
    if (expiraCurand(expira, 60_000)) {
      void peAdresaNoua(true).then((ok) => {
        if (!ok) void audio.play().catch(() => {});
      });
      return;
    }
    void audio.play().catch(() => {});
  }

  onCleanup(() => audio.pause());

  // Volumul egalat: cardul n-are bară de volum, deci la `<audio>` ajunge doar factorul piesei, ca o piesă masterizată
  // prea tare să nu sară peste celelalte. Refăcut când cardul primește altă piesă.
  createEffect(() => {
    audio.volume = volumAuzit(1, props.piesa.corectieVolum);
  });

  const total = () => durata() || props.piesa.durata || 0;
  const rest = () => props.total - 1;
  const detalii = () =>
    [
      props.piesa.sursa,
      props.piesa.durata ? formateazaDurata(props.piesa.durata * 1000) : null,
    ]
      .filter(Boolean)
      .join(" · ");

  function muta(e: MouseEvent & { currentTarget: HTMLDivElement }) {
    const cutie = e.currentTarget.getBoundingClientRect();
    if (total() > 0)
      audio.currentTime = ((e.clientX - cutie.left) / cutie.width) * total();
  }

  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        gap: "8px",
        "margin-top": "10px",
        padding: "10px",
        "border-radius": "14px",
        background: C.foaie,
      }}
    >
      {/* `preload="none"`: cardul se deschide la fiecare click pe un om, iar piesa nu trebuie trasă dacă nu pornește. */}
      <audio
        ref={(el) => {
          audio = el;
          onCleanup(oSinguraPiesa(el));
        }}
        preload="none"
        onPlay={() => setCanta(true)}
        onPause={() => setCanta(false)}
        onEnded={() => setCanta(false)}
        onError={() => {
          const cod = audio.error?.code;
          if (cod === 2 || cod === 4) void peAdresaNoua(canta());
        }}
        onTimeUpdate={() => setPozitie(audio.currentTime)}
        onLoadedMetadata={() =>
          setDurata(Number.isFinite(audio.duration) ? audio.duration : 0)
        }
      />
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <Show
          when={props.piesa.copertaUrl}
          fallback={
            <span
              style={{
                width: "42px",
                height: "42px",
                "flex-shrink": 0,
                display: "flex",
                "align-items": "center",
                "justify-content": "center",
                "border-radius": "10px",
                background: C.roz,
                color: C.negru,
              }}
            >
              <Symbol size={18}>music_note</Symbol>
            </span>
          }
        >
          {(coperta) => (
            <img
              src={coperta()}
              alt=""
              style={{
                width: "42px",
                height: "42px",
                "flex-shrink": 0,
                "border-radius": "10px",
                "object-fit": "cover",
              }}
            />
          )}
        </Show>
        <div style={{ flex: 1, "min-width": 0 }}>
          <div
            style={{
              "font-size": "14px",
              "font-weight": 700,
              overflow: "hidden",
              "text-overflow": "ellipsis",
              "white-space": "nowrap",
            }}
          >
            {props.piesa.titlu}
          </div>
          <Show when={detalii()}>
            <div
              style={{
                "font-size": "12px",
                color: C.stins,
                overflow: "hidden",
                "text-overflow": "ellipsis",
                "white-space": "nowrap",
              }}
            >
              {detalii()}
            </div>
          </Show>
        </div>
        <Show when={rest() > 0}>
          <a
            href={props.profilUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Încă ${rest()} piese, pe profilul complet`}
            style={{
              "min-width": "36px",
              height: "28px",
              padding: "0 8px",
              "box-sizing": "border-box",
              display: "flex",
              "align-items": "center",
              "justify-content": "center",
              "border-radius": "14px",
              background: C.fundal,
              color: C.negru,
              "font-size": "13px",
              "font-weight": 700,
              "text-decoration": "none",
            }}
          >
            +{rest()}
          </a>
        </Show>
      </div>
      <div style={{ display: "flex", "align-items": "center", gap: "10px" }}>
        <button
          type="button"
          class="bbt-moale"
          aria-label={canta() ? "Pauză" : "Ascultă"}
          onClick={() => (canta() ? audio.pause() : reda())}
          style={{
            width: "34px",
            height: "34px",
            "flex-shrink": 0,
            display: "flex",
            "align-items": "center",
            "justify-content": "center",
            padding: 0,
            border: "none",
            "border-radius": "50%",
            background: C.negru,
            color: C.fundal,
            cursor: "pointer",
          }}
        >
          <Symbol size={18}>{canta() ? "pause" : "play_arrow"}</Symbol>
        </button>
        <div
          onClick={muta}
          style={{ flex: 1, padding: "8px 0", cursor: "pointer" }}
        >
          <div
            style={{
              height: "4px",
              "border-radius": "2px",
              overflow: "hidden",
              background: C.linie,
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${total() > 0 ? (pozitie() / total()) * 100 : 0}%`,
                background: C.negru,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
