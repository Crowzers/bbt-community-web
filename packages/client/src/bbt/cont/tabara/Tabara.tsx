import {
  For,
  JSX,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  untrack,
} from "solid-js";

import { useQuery } from "@tanstack/solid-query";

import { useDevice } from "@revolt/common";
import { useLocation } from "@revolt/routing";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { BBT_SITE_URL } from "../../config";
import { InelNivel } from "../../InelNivel";
import { apasa, muzica } from "../../muzica/player";
import { cerereCont } from "../../tokenBbt";
import { ButonDescarcaPiesa } from "../ButonDescarcaPiesa";
import {
  inDesfasurare,
  lei,
  reala,
  useCont,
  useExperiente,
  useSesiune,
  zi,
  zilePana,
  zileRo,
} from "../date";
import { BaraPlata, perioada } from "../Experiente";
import { ButonPlateste } from "../Plata";
import type { Experienta, Inscriere } from "../tipuri";
import {
  Buton,
  C,
  CampText,
  Card,
  DE_FONTE,
  Eticheta,
  Incarcare,
  Mesaj,
  MesajSalvare,
  Pastila,
  StareGoala,
} from "../ui";

import type { CalendarTabara } from "../calendarIcs";
import {
  ListaOameni,
  NumeOameni,
  PastilaRol,
  useDeschideOmul,
} from "../CardOm";
import type { LinkuriNavigare } from "../tipuri";
import { type ProgramZi, etichetaZi, parseProgram } from "./continut";
import { butonMic } from "./DecupajPatrat";
import {
  type OmTabara,
  IncarcaPiesaSesiunii,
  InlocuiesteFisierul,
} from "./IncarcaPiesaSesiunii";
import {
  type Pregatire,
  BlocVot,
  CeIeiCuTine,
  CumAjungiBloc,
  PregatireaTa,
} from "./InfoTabara";
import {
  type Coleg,
  type Piesa,
  type SesiunePentruUrcare,
  Playlist,
  numeAutor,
  piesaRedata,
} from "./Playlist";
import { SesiuneExtra } from "./SesiuneExtra";
import type { FelVot, StareVot } from "./VotParty";

/**
 * Cum apare un coleg de cameră: numele de scenă, iar cine n-are unul, doar prenumele. Aceeași regulă pe site, în aplicație
 * și aici (25 nov 2026): înainte site-ul scria „Vlad”, iar hub-ul și aplicația „Vlad Stan”.
 */
const numeColeg = (o: OmTabara) =>
  o.numeAfisat?.trim() || o.numeComplet.trim().split(/\s+/)[0] || o.numeComplet;

/**
 * BBT: pagina unei tabere în hub, `/cont/tabara/:id`. Copia lui `website/src/app/my-camp/[id]/`
 * (`page.tsx` + `MyCampTabs.tsx`). Design: `2026-10-20-hub-standalone-cont-design.md`, Faza 7.
 *
 * 🔥 **Aranjată după 23e** (30 oct 2026): banda roz sus, apoi trei coloane (plata cu actele, programul zilei,
 * camera), iar dedesubt filele de dinainte. Plata e aceeași ca în Experiențele mele (`participant/experiente`).
 * Din 23e lipsesc, dinadins: „Acces QR" (taberele n-au bilet), „# 4 canale" (canalele stau în Community),
 * mentorii numărați și transportul (nu există în date), „Maps" și „Sună hotelul" (camera n-are adresă și telefon).
 *
 * ⚠️ Notițele LIVE se scriu pe pagina lor (`NotitaLive.tsx`), peste același document Yjs ca site-ul. Un `textarea` cu PUT
 * aici ar suprascrie starea CRDT a celorlalți; aici se vede doar previzualizarea.
 *
 * Din 22 nov 2026 piesa se încarcă din cardul sesiunii (`IncarcaPiesaSesiunii.tsx`), nu din fila „Piese” (fostă „Playlist”):
 * design `admin/docs/plans/2026-11-22-piesa-sesiunii-artwork-design.md`. Cardul își arată și piesele, cu coperta și play.
 */

/** Un coleg de cameră, cum îl trimite adminul pentru cardul de om (25 nov 2026). Câmpurile noi lipsesc la un admin mai vechi. */
interface ColegCamera extends Coleg {
  rolPrincipal?: string | null;
}

interface InfoTabara {
  camp: {
    nume: string;
    locatie: string;
    dataStart: string;
    dataEnd: string;
    programGeneral: string | null;
    mentorNume: string | null;
    mentorBio: string | null;
    /** Afișul și coperta taberei: rezerva pentru piesele fără artwork (cele de dinainte de 22 nov 2026). */
    afisUrl?: string | null;
    imgUrl?: string | null;
    /** Fila de informații (25 nov 2026, varianta A): navigarea, calendarul, ce iei, votul. Lipsesc la un admin mai vechi. */
    navigare?: LinkuriNavigare | null;
    calendar?: CalendarTabara | null;
    ceIeiCuTine?: string[];
    /**
     * Votul de Banger, după party (7 dec 2026): se deschide singur a doua zi la 12:00 și se închide în ziua următoare la
     * 20:00, ora României. Starea și fereastra vin gata de la server, ca hub-ul să nu-și scrie propria regulă de timp.
     * `votBangerDeLa` / `votBangerPanaLa` = fereastra, `null` = tabăra n-are vot. `votBangerFel`: `dupaParty`, sau
     * `laParty` la tabăra care a votat 10 minute la party (6 dec, deja închisă). Lipsă = admin mai vechi.
     */
    votBangerStare?: StareVot;
    votBangerDeschis?: boolean;
    votBangerFel?: FelVot | null;
    votBangerDeLa?: string | null;
    votBangerPanaLa?: string | null;
  };
  /** „Pregătirea ta” (`lib/reguli/pregatireTabara.ts` din admin). `null` = fără comandă (echipa). */
  pregatire?: Pregatire | null;
  room: {
    numar: string;
    etaj: number | null;
    cladire: string | null;
    capacitate: number;
    assignments: { participant: ColegCamera }[];
  } | null;
  mealPreference: { isVegetarian: boolean; alergeni: string | null };
  participanti: Coleg[];
  /** Echipa BBT (4 dec 2026): se bifează pe piesă doar cu numele. Lipsă = admin mai vechi. */
  echipaBBT?: Coleg[];
  currentParticipantId: string;
  /**
   * Cu ce rol e omul în tabără (29 nov 2026, `admin/lib/reguli/rolLaTabara.ts`). Producătorul executiv și echipa n-au
   * cameră de văzut: fără coloana Camerei și fără fila ei. Lipsă = admin mai vechi = participant.
   */
  rol?: "participant" | "producator" | "echipa";
}

interface Sesiune extends SesiunePentruUrcare {
  startTime: string;
  endTime: string;
  studio: { numar: number; locatie: string };
  formator: { id: string; nume: string } | null;
  /** Producătorul executiv (22 nov 2026): intră singur printre autorii piesei sesiunii, ca membrii ei. */
  producator?: OmTabara | null;
  /** Toți producătorii executivi ai sesiunii (4 dec 2026). Lipsă = admin mai vechi: atunci doar `producator`. */
  producatori?: OmTabara[];
  /**
   * Sesiunea a început, deci i se poate încărca piesa (D3). Regula o calculează serverul, ca site-ul, hub-ul și aplicația să
   * n-o copieze. Lipsă = admin mai vechi: atunci butonul rămâne, iar serverul refuză cu motivul lui.
   */
  poateIncarca?: boolean;
  /** De ce nu (3 dec 2026): doar producătorii încarcă, și doar de la începutul sesiunii până se termină tabăra. Lipsă = admin vechi. */
  deCeNuPoateIncarca?: "doarProducatorii" | "neinceputa" | "terminata" | null;
  /** `false` = sesiune pe care omul din echipă doar o vede (29 nov 2026): fără încărcare și fără notiță. Lipsă = a mea. */
  aMea?: boolean;
  note: { content: string; updatedAt: string } | null;
  participants: { participant: Coleg }[];
  /**
   * Sesiune extra (6 dec 2026): creată de un producător executiv în afara orarului, doar cu oamenii. Are `numar = 0`, ora
   * = momentul creării și studioul celui care a creat-o, deci niciunul nu se arată. `titlu` = numele dat de el, opțional.
   * Lipsă = admin vechi = sesiune din orar.
   */
  extra?: boolean;
  titlu?: string | null;
}

/** Numele sesiunii extra: cel dat de executiv, altfel „Sesiune extra” (ca pe site). */
const numeExtra = (s: Sesiune) => s.titlu?.trim() || "Sesiune extra";

/** Artwork-ul piesei; piesele de dinainte de 22 nov 2026 n-au, și cad pe afișul sau coperta taberei, ca pe site. */
const copertaPiesei = (p: Piesa, camp: InfoTabara["camp"]) =>
  p.coverUrl ?? camp.afisUrl ?? camp.imgUrl ?? null;

// Filele de sub cele trei coloane (23e). „Program" = programul pe zile, meniul și mentorul (fosta filă „Info").
// „Piese”, nu „Playlist” (userul, 22 nov 2026, D12): piesele se încarcă din sesiuni, fila doar le adună.
const FILE = [
  // „Info” (25 nov 2026, userul), ca pe site: aici stau pregătirea, cum ajungi, ce iei, programul și masa.
  { id: "program", text: "Info" },
  // Mentorul în fila lui (userul, 22 nov 2026), ca pe site și în aplicație. Fila apare doar când tabăra are mentor.
  { id: "mentor", text: "Mentor" },
  { id: "sesiuni", text: "Sesiuni" },
  { id: "piese", text: "Piese" },
  { id: "camera", text: "Camera" },
] as const;
type Fila = (typeof FILE)[number]["id"];

const ora = (iso: string) =>
  new Date(iso).toLocaleTimeString("ro-RO", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Bucharest",
  });
const ziScurta = (iso: string) =>
  new Date(iso).toLocaleDateString("ro-RO", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/Bucharest",
  });

export function Tabara(props: { id: string }) {
  const sesiune = useSesiune();
  const cont = useCont();
  const experiente = useExperiente();
  const cere =
    <T,>(cale: string) =>
    () =>
      cerereCont<T>(sesiune(), cale);
  // Patru cereri în paralel, ca pe site. Doar `info` e obligatoriu: fără el, tabăra nu e a omului.
  const info = useQuery(() => ({
    queryKey: ["bbt-tabara", props.id, "info"],
    queryFn: cere<InfoTabara>(`/api/public/camps/${props.id}/info`),
    retry: 1,
  }));
  const sesiuni = useQuery(() => ({
    queryKey: ["bbt-tabara", props.id, "sesiuni"],
    queryFn: cere<Sesiune[]>(`/api/public/camps/${props.id}/my-sessions`),
    retry: 1,
  }));
  const playlist = useQuery(() => ({
    queryKey: ["bbt-tabara", props.id, "playlist"],
    queryFn: cere<Piesa[]>(`/api/public/camps/${props.id}/playlist`),
    retry: 1,
  }));
  const notita = useQuery(() => ({
    queryKey: ["bbt-tabara", props.id, "notita"],
    queryFn: cere<{ content?: string } | null>(
      `/api/public/camps/${props.id}/my-note`,
    ),
    retry: 1,
  }));
  // `?fila=camera` și `?la=acte`: scurtăturile de pe cardul din My Camps.
  const adresa = new URLSearchParams(useLocation().search);
  // `?fila=playlist` vine din linkurile de dinainte de 22 nov 2026, când fila se chema așa.
  const filaCeruta =
    adresa.get("fila") === "playlist" ? "piese" : adresa.get("fila");
  const [fila, setFila] = createSignal<Fila>(
    FILE.find((f) => f.id === filaCeruta)?.id ?? "program",
  );
  // `?fila=camera` deschis de producător sau de echipă (29 nov 2026): n-au fila Camerei, deci pagina cade pe Info.
  createEffect(() => {
    if (
      info.data &&
      (info.data.rol ?? "participant") !== "participant" &&
      fila() === "camera"
    )
      setFila("program");
  });
  createEffect(() => {
    if (info.data && adresa.get("la") === "acte") {
      requestAnimationFrame(() =>
        document
          .getElementById("bbt-acte")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    }
  });
  let file: HTMLDivElement | undefined;
  const mergiLa = (f: Fila) => {
    setFila(f);
    file?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Plata vine din Experiențele mele (aceeași regulă de bani), documentele din `/me` (contractul și facturile).
  const experienta = () =>
    [
      ...(experiente.data?.active ?? []),
      ...(experiente.data?.trecute ?? []),
    ].find((e) => e.fel === "camp" && e.id === props.id);
  const inscriere = () =>
    (cont.data?.inscrieri ?? []).find(
      (i) => i.camp.id === props.id && reala(i.statusPlata),
    );

  return (
    <Switch>
      <Match when={info.isLoading}>
        <Incarcare />
      </Match>
      <Match when={info.isError || !info.data}>
        <Mesaj fel="eroare">
          Nu am putut deschide tabăra. Încearcă din nou peste un minut.
        </Mesaj>
      </Match>
      <Match when={info.data}>
        {(d) => (
          <div
            style={{ display: "flex", "flex-direction": "column", gap: "16px" }}
          >
            {/* Banda roz din 23e: când, unde, cine. */}
            <div
              style={{
                display: "flex",
                "align-items": "flex-end",
                "justify-content": "space-between",
                gap: "16px",
                "flex-wrap": "wrap",
                padding: "28px",
                "border-radius": "32px",
                background: C.roz,
              }}
            >
              <div style={{ "min-width": 0 }}>
                <Eticheta culoare={C.text}>
                  {perioada(d().camp.dataStart, d().camp.dataEnd)} ·{" "}
                  {d().camp.locatie}
                </Eticheta>
                <h1
                  style={{
                    ...DE_FONTE,
                    margin: "8px 0 14px",
                    "font-size": "48px",
                    "line-height": "1",
                  }}
                >
                  {d().camp.nume}
                </h1>
                <Show when={d().participanti.length}>
                  <span
                    style={{
                      display: "inline-flex",
                      // 23e: 11 / 16, text gros de 13.
                      padding: "11px 16px",
                      "border-radius": "999px",
                      background: C.rozDeschis,
                      "font-size": "13px",
                      "font-weight": 800,
                    }}
                  >
                    {d().participanti.length} participanți
                  </span>
                </Show>
              </div>
              <Show
                when={inDesfasurare(d().camp.dataStart, d().camp.dataEnd)}
                fallback={
                  <Show when={zilePana(d().camp.dataStart) > 0}>
                    <Pastila fel="asteapta">
                      {zilePana(d().camp.dataStart) === 1
                        ? "mâine"
                        : `în ${zileRo(zilePana(d().camp.dataStart))}`}
                    </Pastila>
                  </Show>
                }
              >
                <Pastila fel="neutru">În desfășurare</Pastila>
              </Show>
            </div>

            <div
              style={{
                display: "grid",
                "grid-template-columns": "repeat(auto-fit, minmax(260px, 1fr))",
                gap: "12px",
                "align-items": "start",
              }}
            >
              {/* Producătorul și echipa n-au comandă (29 nov 2026): fără cardul de plată și acte, ca în aplicație. */}
              <Show when={(d().rol ?? "participant") === "participant"}>
                <div id="bbt-acte" style={{ "scroll-margin-top": "16px" }}>
                  <PlataSiDocumente
                    experienta={experienta()}
                    inscriere={inscriere()}
                  />
                </div>
              </Show>
              <ProgramAzi d={d()} laToate={() => mergiLa("program")} />
              <Show when={(d().rol ?? "participant") === "participant"}>
                <CameraPeScurt d={d()} laDetalii={() => mergiLa("camera")} />
              </Show>
            </div>

            <div
              ref={file}
              role="tablist"
              style={{
                display: "flex",
                gap: "8px",
                "flex-wrap": "wrap",
                "margin-top": "12px",
              }}
            >
              <For
                each={FILE.filter(
                  (f) =>
                    (f.id !== "mentor" || !!d().camp.mentorNume) &&
                    (f.id !== "camera" ||
                      (d().rol ?? "participant") === "participant"),
                )}
              >
                {(f) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={fila() === f.id}
                    onClick={() => setFila(f.id)}
                    style={{
                      height: "40px",
                      padding: "0 18px",
                      "border-radius": "999px",
                      border: "0",
                      background: fila() === f.id ? C.negru : C.foaie,
                      color: fila() === f.id ? C.peNegru : C.stins,
                      "font-family": "inherit",
                      "font-size": "14px",
                      "font-weight": 700,
                      cursor: "pointer",
                    }}
                  >
                    {f.text}
                  </button>
                )}
              </For>
            </div>

            <div style={{ "max-width": "760px" }}>
              <Switch>
                <Match when={fila() === "program"}>
                  <FilaInfo
                    id={props.id}
                    d={d()}
                    laPiese={() => mergiLa("piese")}
                  />
                </Match>
                <Match when={fila() === "mentor" && d().camp.mentorNume}>
                  <FilaMentor d={d()} />
                </Match>
                <Match when={fila() === "sesiuni"}>
                  <FilaSesiuni
                    euId={d().currentParticipantId}
                    euNume={
                      d().participanti.find(
                        (p) => p.id === d().currentParticipantId,
                      )?.numeComplet ?? ""
                    }
                    id={props.id}
                    sesiuni={sesiuni.data ?? []}
                    incarc={sesiuni.isLoading}
                    notita={notita.data?.content ?? ""}
                    piese={playlist.data ?? []}
                    participanti={d().participanti}
                    echipaBBT={d().echipaBBT ?? []}
                    coperta={(p) => copertaPiesei(p, d().camp)}
                    numeTabara={d().camp.nume}
                    laIncarcat={() => void playlist.refetch()}
                    laSesiuneNoua={() => void sesiuni.refetch()}
                  />
                </Match>
                <Match when={fila() === "piese"}>
                  <Show when={!playlist.isLoading} fallback={<Incarcare />}>
                    <Playlist
                      campId={props.id}
                      stareVot={d().camp.votBangerStare}
                      felVot={d().camp.votBangerFel}
                      dataEnd={d().camp.dataEnd}
                      deLaInfo={d().camp.votBangerDeLa}
                      panaLaInfo={d().camp.votBangerPanaLa}
                      votant={(d().rol ?? "participant") === "participant"}
                      initiale={playlist.data ?? []}
                      coperta={(p) => copertaPiesei(p, d().camp)}
                      numeTabara={d().camp.nume}
                      laSesiuni={() => setFila("sesiuni")}
                    />
                  </Show>
                </Match>
                <Match
                  when={
                    fila() === "camera" &&
                    (d().rol ?? "participant") === "participant"
                  }
                >
                  <FilaCamera d={d()} />
                </Match>
              </Switch>
            </div>
          </div>
        )}
      </Match>
    </Switch>
  );
}

/** Coloana stângă din 23e: rata de plătit și actele (contractul, facturile). */
function PlataSiDocumente(props: {
  experienta?: Experienta;
  inscriere?: Inscriere;
}) {
  const pr = () => props.experienta?.progres ?? null;
  const facturi = () =>
    (props.inscriere?.plati ?? []).filter((p) => p.fgoFacturaLink);
  const contract = () => props.inscriere?.contract ?? null;
  const semnat = () =>
    contract()?.stare === "Semnat" && contract()?.link ? contract()! : null;
  return (
    <Card
      style={{
        padding: "18px",
        display: "flex",
        "flex-direction": "column",
        gap: "12px",
      }}
    >
      <Show when={pr()}>
        {(p) => (
          <>
            <div
              style={{
                display: "flex",
                "justify-content": "space-between",
                gap: "10px",
              }}
            >
              <Eticheta>
                {p().nrTranse === 1
                  ? "Plată integrală"
                  : `Plată · ${p().nrTranse} rate`}
              </Eticheta>
              <span style={{ "font-size": "14px", "font-weight": 700 }}>
                {p().platit.toLocaleString("ro-RO")} / {lei(p().total)}
              </span>
            </div>
            <BaraPlata
              platit={p().platit}
              total={p().total}
              nrTranse={p().nrTranse}
            />
            <Show
              when={props.experienta?.plata}
              fallback={
                <p
                  style={{ margin: 0, "font-size": "16px", "font-weight": 700 }}
                >
                  Plătit integral
                </p>
              }
            >
              {(pl) => (
                <div
                  style={{
                    display: "flex",
                    "flex-direction": "column",
                    gap: "10px",
                    "align-items": "flex-start",
                  }}
                >
                  <div>
                    <p
                      style={{
                        ...DE_FONTE,
                        margin: 0,
                        "font-size": "24px",
                        color: pl().intarziat ? C.rosu : C.text,
                      }}
                    >
                      {pl().actiune === "contract"
                        ? "Contract de semnat"
                        : pl().actiune === "integral"
                          ? lei(pl().suma)
                          : `Rata ${pl().numarTransa} · ${lei(pl().suma)}`}
                    </p>
                    <Show when={pl().scadentaLa && pl().actiune !== "contract"}>
                      <p
                        style={{
                          margin: "2px 0 0",
                          color: C.stins,
                          "font-size": "14px",
                        }}
                      >
                        {pl().intarziat ? "întârziată, scadentă " : "scadentă "}
                        {zi(pl().scadentaLa!)}
                      </p>
                    </Show>
                  </div>
                  <ButonPlateste mic plata={pl()} progres={p()} />
                </div>
              )}
            </Show>
          </>
        )}
      </Show>

      <div style={{ "margin-top": pr() ? "8px" : "0" }}>
        <Eticheta>Documente</Eticheta>
      </div>
      <Show
        when={semnat() || facturi().length}
        fallback={
          <p style={{ margin: 0, color: C.stins, "font-size": "14px" }}>
            Contractul și facturile apar aici după semnare și plată.
          </p>
        }
      >
        {/* Contractul semnat se deschide pe site, cu „Descarcă" (`/contract/<token>`); facturile, la FGO. */}
        <Show when={semnat()}>
          {(c) => (
            <RandDocument
              href={`${BBT_SITE_URL}${c().link}`}
              text={`Contract semnat nr. ${c().numar}`}
            />
          )}
        </Show>
        <For each={facturi()}>
          {(f) => (
            <RandDocument
              href={f.fgoFacturaLink!}
              text={`Factură ${props.inscriere!.nrTranse === 1 ? "" : `rata ${f.numarTransa} `}${f.fgoFacturaSerie ?? ""}-${f.fgoFacturaNumar ?? ""}`}
            />
          )}
        </For>
      </Show>
    </Card>
  );
}

function RandDocument(props: { href: string; text: string }) {
  return (
    <a
      href={props.href}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        display: "flex",
        "align-items": "center",
        "justify-content": "space-between",
        gap: "10px",
        color: C.text,
        "font-size": "14px",
        "font-weight": 600,
        "text-decoration": "none",
      }}
    >
      {props.text}
      <Symbol size={18}>download</Symbol>
    </a>
  );
}

/** Ziua din program care ține azi (1-based); înainte de tabără, prima; după, ultima. */
function ziuaDeAzi(dataStart: string, nrZile: number): number {
  const z = 1 - zilePana(dataStart);
  return Math.min(Math.max(z, 1), Math.max(nrZile, 1));
}

/** Ziua de azi din program (sau prima zi, înainte de tabără), cu „Toate zilele ›" spre fila Program (23e). */
function ProgramAzi(props: { d: InfoTabara; laToate: () => void }) {
  const program = () => parseProgram(props.d.camp.programGeneral);
  const ziua = () => ziuaDeAzi(props.d.camp.dataStart, program()?.length ?? 0);
  const intrari = () =>
    [...(program()?.find((z) => z.ziua === ziua())?.intrari ?? [])].sort(
      (a, b) => a.ora.localeCompare(b.ora),
    );
  return (
    <Card style={{ padding: "18px" }}>
      <div
        style={{
          display: "flex",
          "justify-content": "space-between",
          gap: "10px",
          "margin-bottom": "10px",
        }}
      >
        <Eticheta>
          Program
          <Show when={program()?.length}>
            {" "}
            · {etichetaZi(props.d.camp.dataStart, ziua()).split(" - ")[1]}
          </Show>
        </Eticheta>
        <button
          type="button"
          onClick={() => props.laToate()}
          style={{
            padding: 0,
            border: 0,
            background: "transparent",
            color: C.text,
            "font-family": "inherit",
            "font-size": "14px",
            "font-weight": 700,
            cursor: "pointer",
          }}
        >
          Toate zilele ›
        </button>
      </div>
      <Show
        when={intrari().length}
        fallback={
          <p style={{ margin: 0, color: C.stins, "font-size": "14px" }}>
            Programul apare aici imediat ce e gata.
          </p>
        }
      >
        <For each={intrari()}>
          {(i) => (
            <div
              style={{
                display: "flex",
                gap: "10px",
                padding: "8px 10px",
                "border-radius": "14px",
              }}
            >
              <span
                style={{
                  width: "40px",
                  "flex-shrink": 0,
                  "font-size": "13px",
                  "font-weight": 800,
                  "font-variant-numeric": "tabular-nums",
                }}
              >
                {i.ora || "-"}
              </span>
              <span style={{ "font-size": "14px", "font-weight": 700 }}>
                {i.titlu}
              </span>
            </div>
          )}
        </For>
      </Show>
    </Card>
  );
}

/** Coloana dreaptă din 23e: camera. Transportul din machetă nu există încă în date, deci lipsește. */
function CameraPeScurt(props: { d: InfoTabara; laDetalii: () => void }) {
  const colegi = () =>
    (props.d.room?.assignments ?? [])
      .filter((a) => a.participant.id !== props.d.currentParticipantId)
      .map(({ participant: p }) => ({
        id: p.id,
        nume: numeColeg(p),
        stoatUserId: p.stoatUserId,
        username: p.username,
      }));
  return (
    <Card
      style={{
        padding: "18px",
        display: "flex",
        "flex-direction": "column",
        gap: "8px",
      }}
    >
      <Eticheta>Cazare</Eticheta>
      <Show
        when={props.d.room}
        fallback={
          <p style={{ margin: 0, color: C.stins, "font-size": "14px" }}>
            Repartizarea camerelor se anunță aici.
          </p>
        }
      >
        {(camera) => (
          <>
            <p style={{ ...DE_FONTE, margin: 0, "font-size": "24px" }}>
              Camera {camera().numar}
            </p>
            <Show when={camera().cladire || camera().etaj != null}>
              <p style={{ margin: 0, color: C.stins, "font-size": "14px" }}>
                {[
                  camera().cladire,
                  camera().etaj != null ? `etajul ${camera().etaj}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </Show>
            <Show when={colegi().length}>
              <p style={{ margin: 0, "font-size": "14px" }}>
                {/* Numele se apasă și aici, ca în fila camerei (25 nov 2026). */}
                cu <NumeOameni oameni={colegi()} />
              </p>
            </Show>
            <div style={{ "margin-top": "6px" }}>
              <Buton piele="alb" mic onClick={() => props.laDetalii()}>
                Detalii cameră
              </Buton>
            </div>
          </>
        )}
      </Show>
    </Card>
  );
}

function Bloc(props: {
  titlu: string;
  simbol?: string;
  actiune?: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <Card style={{ padding: "16px 18px" }}>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "12px",
          "margin-bottom": "12px",
        }}
      >
        <span
          style={{
            display: "inline-flex",
            "align-items": "center",
            gap: "8px",
            color: C.stins,
          }}
        >
          <Show when={props.simbol}>
            <Symbol size={14}>{props.simbol!}</Symbol>
          </Show>
          <Eticheta>{props.titlu}</Eticheta>
        </span>
        {props.actiune}
      </div>
      {props.children}
    </Card>
  );
}

const linieRand = {
  display: "flex",
  "align-items": "baseline",
  gap: "12px",
  padding: "6px 0",
  "border-top": `1px solid ${C.linie}`,
};

// Mentorul, scos din „Program & masă” în fila lui (22 nov 2026).
function FilaMentor(props: { d: InfoTabara }) {
  const c = () => props.d.camp;
  return (
    <Bloc titlu="Mentor">
      <p
        style={{
          margin: 0,
          color: C.text,
          "font-weight": 700,
          "font-size": "17px",
        }}
      >
        {c().mentorNume}
      </p>
      <Show when={c().mentorBio}>
        <p
          style={{
            margin: "8px 0 0",
            color: C.stins,
            "font-size": "14px",
            "line-height": "1.55",
          }}
        >
          {c().mentorBio}
        </p>
      </Show>
    </Bloc>
  );
}

/**
 * Prima filă, cu blocurile variantei A de pe site (25 nov 2026) deasupra programului: votul de Banger (după party, din 7 dec 2026), „Pregătirea ta”
 * și „Ce să iei cu tine” înainte, „Cum ajungi” până se termină. Colegii stau în cardul „Cazare” și în fila „Camera”.
 */
function FilaInfo(props: { id: string; d: InfoTabara; laPiese: () => void }) {
  const c = () => props.d.camp;
  const program = () => parseProgram(c().programGeneral);
  const acum = Date.now();
  const inainte = () => acum < new Date(c().dataStart).getTime();
  const dupa = () =>
    acum >= new Date(c().dataEnd).getTime() + 24 * 60 * 60 * 1000;
  const [masaGata, setMasaGata] = createSignal(
    props.d.pregatire?.masa ?? false,
  );
  const [deschideMasa, setDeschideMasa] = createSignal(0);
  let masa: HTMLDivElement | undefined;

  return (
    <div style={{ display: "flex", "flex-direction": "column", gap: "14px" }}>
      <BlocVot
        campId={props.id}
        dataEnd={c().dataEnd}
        stareInfo={c().votBangerStare}
        felInfo={c().votBangerFel}
        deLaInfo={c().votBangerDeLa}
        panaLaInfo={c().votBangerPanaLa}
        votant={(props.d.rol ?? "participant") === "participant"}
        coperta={(songId, coverUrl) =>
          coverUrl ?? c().afisUrl ?? c().imgUrl ?? null
        }
        laPiese={props.laPiese}
      />
      <Show when={inainte() && props.d.pregatire}>
        {(p) => (
          <PregatireaTa
            p={{ ...p(), masa: masaGata() }}
            laPlata={() =>
              document
                .getElementById("bbt-acte")
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
            laMasa={() => {
              setDeschideMasa((n) => n + 1);
              masa?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        )}
      </Show>
      {/* Înainte de tabără „Cum ajungi” stă sus; din prima zi coboară sub program, ca pe site (revizorul hub-aplicație, 25 nov). */}
      <Show when={inainte() && c().locatie}>
        <CumAjungiBloc
          id={props.id}
          locatie={c().locatie}
          navigare={c().navigare}
          calendar={c().calendar}
        />
      </Show>
      <Show when={inainte() && c().ceIeiCuTine?.length}>
        <CeIeiCuTine lista={c().ceIeiCuTine!} />
      </Show>
      <Show when={c().programGeneral}>
        <Bloc titlu="Program">
          {/* Taberele vechi au text liber, nu JSON: atunci se afișează textul, ca pe site. */}
          <Show
            when={program()?.length}
            fallback={
              <p
                style={{
                  margin: 0,
                  color: C.stins,
                  "white-space": "pre-line",
                  "font-size": "14px",
                }}
              >
                {c().programGeneral}
              </p>
            }
          >
            <ProgramPeZile dataStart={c().dataStart} zile={program()!} />
          </Show>
        </Bloc>
      </Show>
      <Show when={!inainte() && !dupa() && c().locatie}>
        <CumAjungiBloc
          id={props.id}
          locatie={c().locatie}
          navigare={c().navigare}
          calendar={c().calendar}
        />
      </Show>
      {/* Meniul zilnic a ieșit pe 25 nov 2026 (userul): se schimba după bucătărie. Mesele stau în program. */}
      <div ref={masa}>
        <PreferinteMasa
          id={props.id}
          initial={props.d.mealPreference}
          deschide={deschideMasa()}
          laSalvat={() => setMasaGata(true)}
          completat={masaGata()}
        />
      </div>
      <Show when={!c().programGeneral}>
        <StareGoala
          titlu="Detaliile vin curând"
          text="Programul taberei apare aici imediat ce e gata."
        />
      </Show>
    </div>
  );
}

/**
 * Programul pe zile, cu câte o pastilă pe zi (22a, „Toate zilele ›" din 23e). Se deschide pe ziua de azi; înainte de
 * tabără, pe prima. Până pe 30 oct toate zilele stăteau una sub alta, iar ziua de azi trebuia căutată.
 */
function ProgramPeZile(props: { dataStart: string; zile: ProgramZi[] }) {
  const [ziua, setZiua] = createSignal(
    untrack(() => ziuaDeAzi(props.dataStart, props.zile.length)),
  );
  const intrari = () =>
    [...(props.zile.find((z) => z.ziua === ziua())?.intrari ?? [])].sort(
      (a, b) => a.ora.localeCompare(b.ora),
    );
  return (
    <>
      <div
        style={{
          display: "flex",
          gap: "6px",
          "flex-wrap": "wrap",
          "margin-bottom": "12px",
        }}
      >
        <For each={props.zile}>
          {(z) => (
            <button
              type="button"
              aria-pressed={ziua() === z.ziua}
              onClick={() => setZiua(z.ziua)}
              style={{
                height: "36px",
                padding: "0 14px",
                "border-radius": "999px",
                border: "0",
                background: ziua() === z.ziua ? C.negru : C.fundal,
                color: ziua() === z.ziua ? C.peNegru : C.text,
                "font-family": "inherit",
                "font-size": "14px",
                "font-weight": 600,
                cursor: "pointer",
              }}
            >
              {etichetaZi(props.dataStart, z.ziua).split(" - ")[1]}
            </button>
          )}
        </For>
      </div>
      <For each={intrari()}>
        {(i) => (
          <div style={linieRand}>
            <span
              style={{
                width: "48px",
                "flex-shrink": 0,
                color: C.text,
                "font-size": "14px",
                "font-weight": 700,
                "font-variant-numeric": "tabular-nums",
              }}
            >
              {i.ora || "-"}
            </span>
            <span style={{ color: C.text, "font-size": "14px" }}>
              {i.titlu}
            </span>
          </div>
        )}
      </For>
    </>
  );
}

/**
 * Restricțiile alimentare. 26 nov 2026 (userul): „Preferințe masă” suna a meniu la alegere, iar cine nu e vegetarian și
 * n-are alergii nu știa cum bifează pasul din „Pregătirea ta” (se bifează la orice rând salvat, și la cel gol, dar nimic
 * nu spunea asta). De aici titlul, butonul „N-am restricții” care salvează golul dintr-o apăsare, și „Fără restricții”
 * după. La fel pe site și în aplicație.
 */
function PreferinteMasa(props: {
  id: string;
  initial: { isVegetarian: boolean; alergeni: string | null };
  /** Crește la „Completează” din „Pregătirea ta” (25 nov 2026): deschide formularul pe loc. */
  deschide?: number;
  laSalvat?: () => void;
  /** Omul a salvat deja (pasul e bifat): golul se citește „Fără restricții”, nu „Nimic completat încă”. */
  completat?: boolean;
}) {
  const sesiune = useSesiune();

  const [salvat, setSalvat] = createSignal(props.initial);
  const [editez, setEditez] = createSignal(false);
  const [veg, setVeg] = createSignal(false);
  const [alergeni, setAlergeni] = createSignal("");
  const [lucrez, setLucrez] = createSignal(false);
  const [stare, setStare] = createSignal<{
    tip: "ok" | "err";
    text: string;
  } | null>(null);

  const porneste = () => {
    setVeg(salvat().isVegetarian);
    setAlergeni(salvat().alergeni ?? "");
    setStare(null);
    setEditez(true);
  };
  createEffect(
    on(
      () => props.deschide ?? 0,
      (n) => n > 0 && porneste(),
      { defer: true },
    ),
  );

  const gol = () => !salvat().isVegetarian && !salvat().alergeni;

  async function salveaza(e: SubmitEvent) {
    e.preventDefault();
    await trimite({ isVegetarian: veg(), alergeni: alergeni().trim() || null });
  }

  async function trimite(nou: {
    isVegetarian: boolean;
    alergeni: string | null;
  }) {
    setLucrez(true);
    try {
      await cerereCont(
        sesiune(),
        `/api/public/camps/${props.id}/meal-preference`,
        { method: "POST", body: JSON.stringify(nou) },
      );
      setSalvat(nou);
      setEditez(false);
      setStare({ tip: "ok", text: "Salvat." });
      props.laSalvat?.();
    } catch {
      setStare({ tip: "err", text: "Nu am putut salva. Încearcă din nou." });
    } finally {
      setLucrez(false);
    }
  }

  return (
    <Bloc
      titlu="Restricții alimentare"
      simbol="restaurant"
      actiune={
        <button
          type="button"
          onClick={() => (editez() ? setEditez(false) : porneste())}
          style={{
            border: "0",
            background: "transparent",
            color: C.stins,
            "font-family": "inherit",
            "font-size": "14px",
            "font-weight": 600,
            cursor: "pointer",
          }}
        >
          {editez() ? "Anulează" : "Editează"}
        </button>
      }
    >
      <Show
        when={editez()}
        fallback={
          <div
            style={{ display: "flex", "flex-direction": "column", gap: "6px" }}
          >
            <Show
              when={!gol()}
              fallback={
                <span
                  style={{
                    color: props.completat ? C.stins : C.slab,
                    "font-size": "14px",
                  }}
                >
                  {props.completat ? "Fără restricții" : "Nimic completat încă"}
                </span>
              }
            >
              <div
                style={{
                  display: "flex",
                  "justify-content": "space-between",
                  color: C.stins,
                  "font-size": "14px",
                }}
              >
                <span>Vegetarian</span>
                <span
                  style={{
                    color: salvat().isVegetarian ? C.verde : C.slab,
                    "font-weight": 600,
                  }}
                >
                  {salvat().isVegetarian ? "Da" : "Nu"}
                </span>
              </div>
            </Show>
            <Show when={salvat().alergeni}>
              <span style={{ color: C.stins, "font-size": "14px" }}>
                Restricții: {salvat().alergeni}
              </span>
            </Show>
            <MesajSalvare stare={stare()} />
          </div>
        }
      >
        <form
          onSubmit={salveaza}
          style={{ display: "flex", "flex-direction": "column", gap: "12px" }}
        >
          <label
            style={{
              display: "flex",
              "align-items": "center",
              gap: "10px",
              color: C.text,
              "font-size": "14px",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={veg()}
              onChange={(e) => setVeg(e.currentTarget.checked)}
            />
            Mâncare vegetariană
          </label>
          <CampText
            eticheta="Alergii sau alte restricții"
            valoare={alergeni()}
            laSchimbare={setAlergeni}
            placeholder="gluten, lactate, nuci"
          />
          <div
            style={{
              display: "flex",
              "align-items": "center",
              "flex-wrap": "wrap",
              gap: "12px",
            }}
          >
            <Buton mic tip="submit" dezactivat={lucrez()}>
              {lucrez() ? "Se salvează…" : "Salvează"}
            </Buton>
            <Buton
              mic
              piele="alb"
              dezactivat={lucrez()}
              onClick={() =>
                void trimite({ isVegetarian: false, alergeni: null })
              }
            >
              N-am restricții
            </Buton>
            <MesajSalvare stare={stare()} />
          </div>
        </form>
      </Show>
    </Bloc>
  );
}

function FilaSesiuni(props: {
  euId: string;
  euNume: string;
  id: string;
  sesiuni: Sesiune[];
  incarc: boolean;
  notita: string;
  piese: Piesa[];
  participanti: Coleg[];
  echipaBBT: Coleg[];
  coperta: (p: Piesa) => string | null;
  /** Sub titlu, în bara de redare. */
  numeTabara: string;
  laIncarcat: () => void;
  /** O sesiune extra tocmai creată: lista sesiunilor se recitește, ca ea să apară pe loc. */
  laSesiuneNoua: () => void;
}) {
  // Un singur formular deschis odată, pe cardul sesiunii lui (D2): piesa se încarcă din sesiunea în care s-a lucrat.
  const [formular, setFormular] = createSignal<string | null>(null);

  // Piesele de pe cardurile sesiunilor cântă prin playerul comun al hub-ului (`muzica/player.ts`, 7 dec 2026): pornite aici,
  // cântă mai departe și după ieșirea din tabără, cu bara mică de jos. Coada = piesele sesiunilor, în ordinea cardurilor, ca
  // în aplicație: fără ea, la final ar fi sărit la prima piesă din fila Piese. Până pe 7 dec cardurile aveau `Audio`-ul lor,
  // oprit la ieșirea din pagină.
  const deCantat = () =>
    inOrdine()
      .flatMap((s) => props.piese.filter((p) => p.sessionId === s.id))
      .map((p) => piesaRedata(p, props.coperta(p), props.numeTabara));
  const cantaId = () =>
    muzica.canta() ? (muzica.curenta()?.id ?? null) : null;
  const comuta = (p: Piesa) => {
    const lista = deCantat();
    apasa(
      lista.find((x) => x.id === p.id) ??
        piesaRedata(p, props.coperta(p), props.numeTabara),
      lista,
    );
  };

  // După oră, ca pe site: sesiunea extra (numărul 0, ora = momentul creării) stă unde s-a lucrat, nu prima în listă,
  // cum ar fi venit după numărul din orar. Cele fără oră (generate, cu anul 1970) rămân la coadă, ca pe site.
  const cheieOra = (x: { startTime: string }) => {
    const t = new Date(x.startTime).getTime();
    return new Date(t).getFullYear() < 2000 ? Number.MAX_SAFE_INTEGER : t;
  };
  const inOrdine = () =>
    [...props.sesiuni].sort((a, b) => cheieOra(a) - cheieOra(b));

  return (
    <Show when={!props.incarc} fallback={<Incarcare />}>
      <div style={{ display: "flex", "flex-direction": "column", gap: "12px" }}>
        {/* Executivul taberei își face singur o sesiune extra (6 dec 2026). Stă deasupra și când n-are încă nicio sesiune. */}
        <SesiuneExtra
          campId={props.id}
          laCreata={() => props.laSesiuneNoua()}
        />
        <Show
          when={props.sesiuni.length}
          fallback={
            <StareGoala
              titlu="Nicio sesiune încă"
              text="Sesiunile tale apar după ce se publică programul."
            />
          }
        >
          <For each={inOrdine()}>
            {(s) => (
              <CardSesiune
                s={s}
                euId={props.euId}
                euNume={props.euNume}
                campId={props.id}
                piese={props.piese.filter((p) => p.sessionId === s.id)}
                participanti={props.participanti}
                echipaBBT={props.echipaBBT}
                coperta={props.coperta}
                cantaId={cantaId()}
                laPlay={comuta}
                deschis={formular() === s.id}
                laDeschide={() => setFormular(s.id)}
                laInchide={() => setFormular(null)}
                laIncarcat={() => {
                  setFormular(null);
                  props.laIncarcat();
                }}
              />
            )}
          </For>
          <NotitaPrivata id={props.id} initial={props.notita} />
        </Show>
      </div>
    </Show>
  );
}

/** Numele autorului pe telefon se taie ultimul, cu „…” (9 dec 2026, varianta C); rolul de lângă el nu se taie. */
const trunchiat: JSX.CSSProperties = {
  overflow: "hidden",
  "text-overflow": "ellipsis",
  "white-space": "nowrap",
  "min-width": 0,
};
const autorStrans: JSX.CSSProperties = {
  display: "flex",
  "align-items": "center",
  gap: "4px",
  "min-width": 0,
};

function CardSesiune(props: {
  s: Sesiune;
  euId: string;
  euNume: string;
  campId: string;
  piese: Piesa[];
  participanti: Coleg[];
  echipaBBT: Coleg[];
  coperta: (p: Piesa) => string | null;
  cantaId: string | null;
  laPlay: (p: Piesa) => void;
  deschis: boolean;
  laDeschide: () => void;
  laInchide: () => void;
  laIncarcat: () => void;
}) {
  const s = () => props.s;
  // „cu X”: producătorii executivi, cu numele de scenă, iar fără el doar prenumele (2 dec 2026, userul, ca pe site și în
  // aplicație; până atunci numele întreg), „cu X și Y” când sunt mai mulți (4 dec 2026). `formator` e rezerva pentru
  // adminul mai vechi.
  const producatori = () =>
    s().producatori ?? (s().producator ? [s().producator!] : []);
  const numeScurt = (p: OmTabara) =>
    p.numeAfisat?.trim() ||
    p.numeComplet.trim().split(/\s+/)[0] ||
    p.numeComplet;
  const cuCine = () =>
    producatori().length > 0
      ? producatori().map(numeScurt).join(", ")
      : s().formator?.nume;
  const deschideOmul = useDeschideOmul();
  // Piesa al cărei fișier se înlocuiește (26 nov 2026). Un singur panou deodată, ca la urcare.
  const [deInlocuit, setDeInlocuit] = createSignal<string | null>(null);
  const piesaDeInlocuit = () => props.piese.find((p) => p.id === deInlocuit());
  // Descărcarea care n-a mers, pe piesa ei (9 dec 2026): sesiunea poate avea mai multe piese.
  const [eroareDescarcare, setEroareDescarcare] = createSignal<{
    id: string;
    mesaj: string;
  } | null>(null);
  // Pe ecran îngust „Download” și „Modifică” nu încap lângă titlu (9 dec 2026): trec pe rândul lor, cât toată cutia piesei.
  const { layout } = useDevice();
  const ingust = () => layout() === "phone";
  return (
    <Card
      style={{
        padding: "16px 18px",
        display: "flex",
        "flex-direction": "column",
        gap: "10px",
        // Lista de căutare a autorilor iese din card; `Card` taie altfel tot ce trece de margine.
        overflow: props.deschis || deInlocuit() ? "visible" : "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          "justify-content": "space-between",
          gap: "12px",
        }}
      >
        <div>
          {/* Sesiunea extra (6 dec 2026) n-are loc în orar: numele ei în locul numărului, fără studio, oră și loc. */}
          <p style={{ margin: 0, color: C.text, "font-weight": 700 }}>
            {s().extra ? numeExtra(s()) : `Sesiunea ${s().numar}`}
          </p>
          <Show when={cuCine()}>
            <p
              style={{
                margin: "2px 0 0",
                color: C.slab,
                "font-size": "14px",
              }}
            >
              {/* Producătorul se apasă (25 nov 2026), ca oamenii sesiunii; formatorul vechi n-are profil, rămâne text. */}
              cu{" "}
              <Show when={producatori().length > 0} fallback={cuCine()}>
                <NumeOameni
                  si="și"
                  oameni={producatori().map((p) => ({
                    id: p.id,
                    nume: numeScurt(p),
                    stoatUserId: p.stoatUserId,
                    username: p.username,
                  }))}
                />
              </Show>
            </p>
          </Show>
        </div>
        {/* La sesiunea extra, „Sesiune extra” ține locul studioului, ca pe site în coloana orei. Fără nume dat, titlul
            spune deja asta și eticheta ar fi fost aceeași de două ori. */}
        <Show when={!s().extra || s().titlu?.trim()}>
          <span
            style={{
              "align-self": "flex-start",
              padding: "3px 10px",
              "border-radius": "999px",
              background: C.fundal,
              color: C.stins,
              "font-size": "14px",
              "font-weight": 600,
              "white-space": "nowrap",
            }}
          >
            {s().extra ? "Sesiune extra" : `Studio ${s().studio.numar}`}
          </span>
        </Show>
      </div>
      <Show when={!s().extra}>
        <div
          style={{
            display: "flex",
            "flex-wrap": "wrap",
            gap: "4px 14px",
            color: C.stins,
            "font-size": "14px",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              "align-items": "center",
              gap: "6px",
            }}
          >
            <Symbol size={14}>schedule</Symbol>
            {ziScurta(s().startTime)} · {ora(s().startTime)} -{" "}
            {ora(s().endTime)}
          </span>
          <span
            style={{
              display: "inline-flex",
              "align-items": "center",
              gap: "6px",
            }}
          >
            <Symbol size={14}>location_on</Symbol>
            {s().studio.locatie}
          </span>
        </div>
      </Show>
      <Show when={s().participants.length}>
        <div>
          <p
            style={{
              margin: "0 0 6px",
              color: C.slab,
              "font-size": "14px",
            }}
          >
            Colegii din studio
          </p>
          {/* Fiecare om cu poza lângă nume și cercul nivelului în jurul ei (2 dec 2026, userul, ca pe site și în aplicație).
              Înainte erau pastile doar cu numele. Cutia inelului e aceeași la toate nivelele, deci și Beginner ține locul. */}
          <div
            style={{
              display: "flex",
              "flex-wrap": "wrap",
              "align-items": "center",
              "column-gap": "12px",
              "row-gap": "2px",
            }}
          >
            <For each={s().participants}>
              {({ participant: p }) => {
                // Numele de scenă, ca pe site și în aplicație: așa se știu oamenii în studio. Din 25 nov 2026 omul se
                // apasă (profilul scurt din Community, altfel cel de pe site); cine se poate deschide are textul îngroșat.
                const eu = p.id === props.euId;
                const sePoate = !eu && !!(p.stoatUserId || p.username);
                const numeOm =
                  p.numeAfisat?.trim() || p.numeComplet.split(" ")[0];
                const nume = eu ? "Tu" : numeOm;
                return (
                  <button
                    type="button"
                    disabled={!sePoate}
                    onClick={() =>
                      void deschideOmul({
                        id: p.id,
                        nume: p.numeComplet,
                        stoatUserId: p.stoatUserId,
                        username: p.username,
                      })
                    }
                    style={{
                      all: "unset",
                      display: "inline-flex",
                      "align-items": "center",
                      gap: "2px",
                      "max-width": "100%",
                      color: sePoate ? C.text : C.stins,
                      "font-size": "14px",
                      "font-weight": sePoate ? 600 : 400,
                      cursor: sePoate ? "pointer" : "default",
                    }}
                  >
                    <InelNivel cheie={p.inel} poza={28}>
                      <Show
                        when={p.avatarUrl}
                        fallback={
                          <span
                            style={{
                              width: "28px",
                              height: "28px",
                              "border-radius": "50%",
                              background: C.negru,
                              color: C.peNegru,
                              display: "flex",
                              "align-items": "center",
                              "justify-content": "center",
                              "font-size": "12px",
                              "font-weight": 700,
                            }}
                          >
                            {/* Din numele omului, nu din „Tu”: altfel poza ta ar purta un „T”. */}
                            {(numeOm[0] ?? "?").toUpperCase()}
                          </span>
                        }
                      >
                        <img
                          src={p.avatarUrl!}
                          alt=""
                          style={{
                            width: "28px",
                            height: "28px",
                            "border-radius": "50%",
                            "object-fit": "cover",
                          }}
                        />
                      </Show>
                    </InelNivel>
                    <span
                      style={{
                        overflow: "hidden",
                        "text-overflow": "ellipsis",
                        "white-space": "nowrap",
                      }}
                    >
                      {nume}
                    </span>
                  </button>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      {/* Piesele sesiunii, cu coperta și play. */}
      <For each={props.piese}>
        {(p) => {
          const canta = () => props.cantaId === p.id;
          // Autorii fără executivi; pe telefon, strânși la primul și „+N” până la apăsare (9 dec 2026, varianta C).
          const [totiAutorii, setTotiAutorii] = createSignal(false);
          const autori = () =>
            (p.contributori ?? p.echipa ?? []).filter((c) => !c.executiv);
          const durata = () =>
            p.duration
              ? `${Math.floor(p.duration / 60)}:${String(p.duration % 60).padStart(2, "0")}`
              : null;
          // Doar producătorii executivi ai sesiunii (5 dec 2026), doar în tabără.
          const modifica = () =>
            p.poateInlocui && !props.deschis && deInlocuit() !== p.id;
          // Pe telefon, lângă „Download”, „Modifică” ia jumătate din rând, centrat (9 dec 2026).
          const butonModifica = (lat: boolean) => (
            <button
              type="button"
              onClick={() => setDeInlocuit(p.id)}
              style={{
                ...butonMic("negru"),
                "flex-shrink": 0,
                ...(lat ? { flex: "1 1 0", "min-width": 0 } : {}),
              }}
            >
              <Symbol size={18}>edit</Symbol>
              Modifică
            </button>
          );
          return (
            <div
              style={{
                display: "flex",
                // `wrap` (9 dec 2026): pe telefon butoanele piesei trec pe rândul lor, sub titlu.
                "flex-wrap": "wrap",
                "align-items": "center",
                gap: "12px",
                padding: "10px",
                "border-radius": "16px",
                background: C.fundal,
              }}
            >
              {/* Play-ul pe copertă (9 dec 2026, userul: „și la sesiuni playul să fie pe copertă ca la piese”), ca pe site:
                  până atunci un cerc roz separat, lângă copertă. Voalul închis ține play-ul alb lizibil și peste un artwork
                  alb; fără copertă, pătratul negru cu nota în colț, ca să se vadă că e o piesă. Pornește aceeași coadă ca
                  cercul de dinainte (`laPlay`, piesele sesiunilor). */}
              <button
                type="button"
                class="bbt-moale"
                onClick={() => props.laPlay(p)}
                aria-label={
                  canta() ? `Pauză, ${p.title}` : `Ascultă ${p.title}`
                }
                style={{
                  position: "relative",
                  width: "48px",
                  height: "48px",
                  padding: 0,
                  border: 0,
                  "border-radius": "10px",
                  overflow: "hidden",
                  background: C.negru,
                  color: C.peNegru,
                  display: "flex",
                  "align-items": "center",
                  "justify-content": "center",
                  "flex-shrink": 0,
                  cursor: "pointer",
                }}
              >
                <Show
                  when={props.coperta(p)}
                  fallback={
                    <span
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        right: "3px",
                        bottom: "1px",
                        opacity: 0.4,
                      }}
                    >
                      <Symbol size={14}>music_note</Symbol>
                    </span>
                  }
                >
                  {(url) => (
                    <>
                      <img
                        src={url()}
                        alt=""
                        style={{
                          position: "absolute",
                          inset: 0,
                          width: "100%",
                          height: "100%",
                          "object-fit": "cover",
                        }}
                      />
                      <span
                        style={{
                          position: "absolute",
                          inset: 0,
                          background: "rgba(0, 0, 0, 0.45)",
                        }}
                      />
                    </>
                  )}
                </Show>
                <span style={{ position: "relative", display: "flex" }}>
                  <Symbol size={22} fill>
                    {canta() ? "pause" : "play_arrow"}
                  </Symbol>
                </span>
              </button>
              <div style={{ "min-width": 0, flex: 1 }}>
                <p
                  style={{
                    margin: 0,
                    color: C.text,
                    "font-size": "16px",
                    "font-weight": 700,
                    overflow: "hidden",
                    "text-overflow": "ellipsis",
                    "white-space": "nowrap",
                  }}
                >
                  {p.title}
                </p>
                {/* Autorii cu pastila rolului (29 nov 2026, varianta C). Producătorul executiv lipsește de aici: cardul îl scrie
                    deja sus, „cu X”. Pe ecran lat rândul nu se rupe: ce nu încape se taie la margine. */}
                <Show
                  when={ingust()}
                  fallback={
                    <p
                      style={{
                        margin: 0,
                        color: C.stins,
                        "font-size": "14px",
                        overflow: "hidden",
                        "white-space": "nowrap",
                        display: "flex",
                        "align-items": "center",
                        gap: "6px",
                      }}
                    >
                      <Show when={durata()}>
                        <span style={{ "flex-shrink": 0 }}>{durata()}</span>
                      </Show>
                      <Show
                        when={autori().length > 0}
                        fallback={
                          <span>{durata() ? "· " : ""}Piesa sesiunii</span>
                        }
                      >
                        <For each={autori()}>
                          {(c, k) => (
                            <span
                              style={{
                                display: "inline-flex",
                                "align-items": "center",
                                gap: "4px",
                                "flex-shrink": 0,
                              }}
                            >
                              <Show when={k() > 0 || durata()}>
                                <span aria-hidden="true">·</span>
                              </Show>
                              {numeAutor(c)}
                              <PastilaRol rol={c.rol} executiv={c.executiv} />
                            </span>
                          )}
                        </For>
                      </Show>
                    </p>
                  }
                >
                  {/* Telefon (9 dec 2026, userul a ales varianta C din trei schițe). ⚠️ Fără durată: lângă copertă rămân
                      ~150 px la 375, iar durata, numele, rolul și „+1” nu încăpeau (probat pe site); durata se vede în
                      player. Strâns: primul autor cu rolul și „+N”; numele se taie ultimul („…”), rolul și „+N” niciodată.
                      Deschis (la apăsare, nu se mai strânge): câte un autor pe rând, fără punctele „·”, care ar fi ajuns la
                      început de rând. Înainte, ceilalți autori se tăiau la margine fără niciun semn că mai există cineva.
                      Variantele respinse: A (autorii rupți pe rânduri lângă copertă) și B (sub copertă, pe toată lățimea).
                      Ca pe site și în aplicație. */}
                  <Show
                    when={totiAutorii()}
                    fallback={
                      <p
                        style={{
                          margin: 0,
                          color: C.stins,
                          "font-size": "14px",
                          display: "flex",
                          "align-items": "center",
                          gap: "6px",
                          "min-width": 0,
                          "white-space": "nowrap",
                        }}
                      >
                        <Show
                          when={autori()[0]}
                          fallback={
                            // Fără durată și aici, ca rândul strâns (9 dec 2026); pe ecran lat rămâne „0:02 · Piesa sesiunii”.
                            <span style={trunchiat}>Piesa sesiunii</span>
                          }
                        >
                          {(c) => (
                            <span style={autorStrans}>
                              <span style={trunchiat}>{numeAutor(c())}</span>
                              <PastilaRol
                                rol={c().rol}
                                executiv={c().executiv}
                              />
                            </span>
                          )}
                        </Show>
                        <Show when={autori().length > 1}>
                          <button
                            type="button"
                            onClick={() => setTotiAutorii(true)}
                            aria-label="Arată toți autorii piesei"
                            style={{
                              "flex-shrink": 0,
                              // Țintă de 44 px la atingere (9 dec 2026), fără să mute „+N”: marginea negativă întoarce
                              // spațiul pe care îl ia padding-ul, deci rândul arată la fel.
                              position: "relative",
                              padding: "12px",
                              margin: "-12px",
                              border: 0,
                              background: "transparent",
                              color: C.text,
                              "font-family": "inherit",
                              "font-size": "14px",
                              "font-weight": 700,
                              "text-decoration": "underline",
                              "text-underline-offset": "2px",
                              cursor: "pointer",
                            }}
                          >
                            +{autori().length - 1}
                          </button>
                        </Show>
                      </p>
                    }
                  >
                    <ul
                      style={{
                        margin: "2px 0 0",
                        padding: 0,
                        "list-style": "none",
                        display: "flex",
                        "flex-direction": "column",
                        gap: "4px",
                      }}
                    >
                      <For each={autori()}>
                        {(c) => (
                          <li
                            style={{
                              ...autorStrans,
                              color: C.stins,
                              "font-size": "14px",
                            }}
                          >
                            <span style={trunchiat}>{numeAutor(c)}</span>
                            <PastilaRol rol={c.rol} executiv={c.executiv} />
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>
                </Show>
              </div>
              {/* Varianta greșită se repară pe piesă, nu cu o piesă nouă lângă ea (26 nov 2026). Doar producătorii executivi ai sesiunii (5 dec 2026), doar în tabără.
                  „Modifică”, nu „Înlocuiește” (6 dec 2026): acum schimbă și coperta. Negru plin cu creion, ca pe site: albul de
                  înainte se pierdea pe rând (userul s-a plâns că nu se vedea); rozul rămâne al încărcării. */}
              {/* „Download” pe piesa sesiunii (9 dec 2026, userul: „să punem butonul de download și pe sesiuni la piesele lor”):
                  aceeași regulă ca în Playlist, doar autorii (`poateDescarca`), înaintea lui „Modifică”, ca pe site. Pe telefon
                  rândul lui, sub titlu, cât toată cutia piesei, centrat (userul: „pe mobil, butonul de download să fie cât tot
                  cardul, centrat”); cu „Modifică” alături, împart rândul egal. Fără „Download”, „Modifică” rămâne lângă titlu. */}
              <Show
                when={p.poateDescarca}
                fallback={<Show when={modifica()}>{butonModifica(false)}</Show>}
              >
                <div
                  style={{
                    display: "flex",
                    "align-items": "center",
                    gap: "8px",
                    ...(ingust() ? { width: "100%" } : { "flex-shrink": 0 }),
                  }}
                >
                  <ButonDescarcaPiesa
                    songId={p.id}
                    lat={ingust()}
                    laEroare={(mesaj) =>
                      setEroareDescarcare(mesaj ? { id: p.id, mesaj } : null)
                    }
                  />
                  <Show when={modifica()}>{butonModifica(ingust())}</Show>
                </div>
              </Show>
              <Show when={eroareDescarcare()?.id === p.id}>
                <span
                  role="alert"
                  style={{ width: "100%", color: C.rosu, "font-size": "14px" }}
                >
                  {eroareDescarcare()?.mesaj}
                </span>
              </Show>
            </div>
          );
        }}
      </For>

      <Show when={!props.deschis && piesaDeInlocuit()}>
        {(piesa) => (
          <InlocuiesteFisierul
            piesa={piesa()}
            sesiuneId={s().id}
            colegiSesiune={s().participants.map(
              ({ participant }) => participant,
            )}
            producatori={producatori()}
            oameniTabara={props.participanti}
            echipaBBT={props.echipaBBT}
            euId={props.euId}
            laInlocuit={() => {
              setDeInlocuit(null);
              props.laIncarcat();
            }}
            laInchide={() => setDeInlocuit(null)}
          />
        )}
      </Show>

      {/* Sesiunea altcuiva, văzută de echipă (29 nov 2026): doar de citit, fără încărcare și fără notiță. */}
      <Show when={s().aMea !== false && (props.deschis || !deInlocuit())}>
        <Show
          when={props.deschis}
          fallback={
            // Doar producătorii, de la începutul taberei până la 03:00 după ultima zi (4 dec 2026). Regula vine gata de la server.
            <Show
              when={s().poateIncarca !== false}
              fallback={
                <p style={{ margin: 0, color: C.stins, "font-size": "14px" }}>
                  {s().deCeNuPoateIncarca === "doarProducatorii"
                    ? "Piesa o încarcă producătorii executivi ai sesiunii."
                    : s().deCeNuPoateIncarca === "terminata"
                      ? "Tabăra s-a terminat, piesele nu se mai încarcă."
                      : "Piesele se încarcă de când începe tabăra."}
                </p>
              }
            >
              <div>
                <button
                  type="button"
                  onClick={() => props.laDeschide()}
                  style={butonMic("roz")}
                >
                  <Symbol size={16}>upload</Symbol>
                  {props.piese.length
                    ? "Mai încarcă o piesă"
                    : "Încarcă piesa sesiunii"}
                </button>
              </div>
            </Show>
          }
        >
          <IncarcaPiesaSesiunii
            campId={props.campId}
            sesiune={{
              id: s().id,
              titlu: s().extra
                ? numeExtra(s())
                : `Sesiunea ${s().numar} · Studio ${s().studio.numar}`,
            }}
            colegiSesiune={s().participants.map(
              ({ participant }) => participant,
            )}
            producatori={producatori()}
            oameniTabara={props.participanti}
            echipaBBT={props.echipaBBT}
            euId={props.euId}
            laIncarcat={() => props.laIncarcat()}
            laInchide={() => props.laInchide()}
          />
        </Show>
      </Show>

      {/* Notițele live, pe pagina lor din hub (vezi antetul fișierului). */}
      <Show when={s().aMea !== false}>
        <a
          // Sesiunea extra (6 dec 2026) n-are studio de arătat: notița scrie numele ei în locul lui „Studio X”.
          href={`/cont/notita/${s().id}?${new URLSearchParams({
            participant: props.euId,
            nume: props.euNume,
            ...(s().extra
              ? { sesiune: numeExtra(s()) }
              : { studio: String(s().studio.numar) }),
          })}`}
          style={{
            display: "block",
            padding: "10px 12px",
            "border-radius": "12px",
            border: `1px solid ${C.linie}`,
            background: "rgba(255,215,49,0.06)",
            "text-decoration": "none",
          }}
        >
          <span
            style={{
              display: "flex",
              "justify-content": "space-between",
              gap: "8px",
              color: C.camps,
              "font-size": "14px",
              "font-weight": 600,
            }}
          >
            Notițele sesiunii · live
            <span
              style={{
                display: "inline-flex",
                "align-items": "center",
                gap: "4px",
                color: C.text,
              }}
            >
              Deschide
            </span>
          </span>
          <Show when={s().note?.content}>
            <span
              style={{
                display: "-webkit-box",
                "-webkit-line-clamp": 3,
                "-webkit-box-orient": "vertical",
                overflow: "hidden",
                "margin-top": "6px",
                color: C.stins,
                "font-size": "14px",
                "white-space": "pre-line",
              }}
            >
              {s().note!.content}
            </span>
          </Show>
        </a>
      </Show>
    </Card>
  );
}

function NotitaPrivata(props: { id: string; initial: string }) {
  const sesiune = useSesiune();

  const [salvat, setSalvat] = createSignal(props.initial);
  const [editez, setEditez] = createSignal(false);
  const [text, setText] = createSignal("");
  const [lucrez, setLucrez] = createSignal(false);
  const [stare, setStare] = createSignal<{
    tip: "ok" | "err";
    text: string;
  } | null>(null);

  async function salveaza() {
    setLucrez(true);
    try {
      await cerereCont(sesiune(), `/api/public/camps/${props.id}/my-note`, {
        method: "PUT",
        body: JSON.stringify({ content: text() }),
      });
      setSalvat(text());
      setEditez(false);
      setStare(null);
    } catch {
      setStare({ tip: "err", text: "Nu am putut salva notița." });
    } finally {
      setLucrez(false);
    }
  }

  return (
    <Bloc
      titlu="Notița mea privată"
      actiune={
        <Show when={!editez()}>
          <button
            type="button"
            onClick={() => {
              setText(salvat());
              setEditez(true);
            }}
            style={{
              border: "0",
              background: "transparent",
              color: C.stins,
              "font-family": "inherit",
              "font-size": "14px",
              "font-weight": 600,
              cursor: "pointer",
            }}
          >
            Editează
          </button>
        </Show>
      }
    >
      <Show
        when={editez()}
        fallback={
          <Show
            when={salvat()}
            fallback={
              <span style={{ color: C.slab, "font-size": "14px" }}>
                Notițe personale despre tabără, vizibile doar pentru tine.
              </span>
            }
          >
            <p
              style={{
                margin: 0,
                color: C.stins,
                "font-size": "14px",
                "line-height": "1.55",
                "white-space": "pre-line",
              }}
            >
              {salvat()}
            </p>
          </Show>
        }
      >
        <textarea
          rows={5}
          value={text()}
          onInput={(e) => setText(e.currentTarget.value)}
          placeholder="Notițe, impresii, idei (doar tu le vezi)"
          style={{
            width: "100%",
            "box-sizing": "border-box",
            padding: "10px 12px",
            "border-radius": "10px",
            border: `1px solid ${C.linie}`,
            background: C.foaieTare,
            color: C.text,
            "font-family": "inherit",
            "font-size": "14px",
            resize: "vertical",
            outline: "none",
          }}
        />
        <div
          style={{
            display: "flex",
            "align-items": "center",
            gap: "8px",
            "margin-top": "10px",
          }}
        >
          <Buton mic onClick={salveaza} dezactivat={lucrez()}>
            {lucrez() ? "Se salvează…" : "Salvează"}
          </Buton>
          <Buton piele="alb" mic onClick={() => setEditez(false)}>
            Renunță
          </Buton>
          <MesajSalvare stare={stare()} />
        </div>
      </Show>
    </Bloc>
  );
}

function FilaCamera(props: { d: InfoTabara }) {
  // Colegii sunt ceilalți: până pe 25 nov 2026 lista îl punea și pe omul însuși (ca în aplicație).
  const colegi = () =>
    (props.d.room?.assignments ?? []).filter(
      (a) => a.participant.id !== props.d.currentParticipantId,
    );
  return (
    <Show
      when={props.d.room}
      fallback={
        <StareGoala
          titlu="Camera vine curând"
          text="Repartizarea camerelor se anunță aici."
        />
      }
    >
      {(r) => (
        <div
          style={{ display: "flex", "flex-direction": "column", gap: "14px" }}
        >
          <Bloc titlu="Camera ta">
            <div
              style={{ display: "flex", "align-items": "center", gap: "14px" }}
            >
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  "border-radius": "16px",
                  background: C.camps,
                  color: "#000",
                  display: "flex",
                  "align-items": "center",
                  "justify-content": "center",
                  "font-size": "20px",
                  "font-weight": 800,
                }}
              >
                {r().numar}
              </div>
              <div style={{ color: C.stins, "font-size": "14px" }}>
                <Show when={r().cladire}>
                  <p style={{ margin: 0, color: C.text, "font-weight": 600 }}>
                    {r().cladire}
                  </p>
                </Show>
                <Show when={r().etaj != null}>
                  <p style={{ margin: 0 }}>Etaj {r().etaj}</p>
                </Show>
                <p style={{ margin: 0, color: C.slab, "font-size": "14px" }}>
                  Capacitate: {r().capacitate} persoane
                </p>
              </div>
            </div>
          </Bloc>
          <Show when={colegi().length}>
            <Bloc titlu="Colegii de cameră">
              {/* Cardul de om (varianta B, 25 nov 2026): poza, numele, pastila rolului; la apăsare, profilul scurt. */}
              <ListaOameni
                oameni={colegi().map(({ participant: p }) => ({
                  id: p.id,
                  nume: numeColeg(p),
                  avatarUrl: p.avatarUrl,
                  rol: p.rolPrincipal ?? p.roles[0] ?? null,
                  stoatUserId: p.stoatUserId,
                  username: p.username,
                }))}
              />
            </Bloc>
          </Show>
        </div>
      )}
    </Show>
  );
}
