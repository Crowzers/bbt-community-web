import { createSignal, For, Show } from "solid-js";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { type PiesaRedata, apasa, muzica, sari } from "../../muzica/player";
import { cerereCont } from "../../tokenBbt";
import { useSesiune } from "../date";
import { C, Card, StareGoala } from "../ui";

import type { CheieInel } from "../../nivele";
import { PastilaRol } from "../CardOm";
import { ButonDescarcaPiesa } from "../ButonDescarcaPiesa";
import { tierPentruNumar } from "./continut";
import {
  type FelVot,
  type StareVot,
  AiVotat,
  candVot,
  CatiAuVotat,
  FereastraVot,
  RezultatVot,
  useVotParty,
} from "./VotParty";

/**
 * BBT: fila „Piese” a taberei în hub (până pe 22 nov 2026 „Playlist”). Copia părții „Piese" din
 * `website/src/app/my-camp/[id]/MyCampTabs.tsx`.
 *
 * Butonul „Adaugă piesă” a plecat de aici pe 22 nov 2026 (D2 din `admin/docs/plans/2026-11-22-piesa-sesiunii-artwork-design.md`):
 * piesa se încarcă din cardul sesiunii ei (`IncarcaPiesaSesiunii.tsx`), cu artwork pătrat obligatoriu. Fără sesiune piesa nu
 * știa din ce studio vine.
 *
 * Reguli păstrate dinadins:
 * - Votul de Banger se dă DUPĂ party (7 dec 2026): se deschide singur a doua zi la 12:00 și se închide în ziua
 *   următoare la 20:00, cu starea de la server (`VotParty.tsx`). 3 – 7 dec ținea 10 minute la party, cu ceas și bare
 *   live; până pe 3 dec hub-ul își socotea singur „votul e închis” din `dataEnd`.
 * - Votul e FINAL și UNIC per tabără: atingerea deschide o confirmare, iar după trimitere nu se mai mută și nu se mai
 *   retrage.
 * - Cât e votul deschis, voturile sunt ASCUNSE pentru toată tabăra, inclusiv pentru cine a votat (7 dec 2026): fără
 *   bare, fără cifre, fără ordinea după voturi. Câștigătorul se anunță la 20:00. Până pe 7 dec cine votase vedea barele.
 * - Piesa ta (la care ai contribuit) nu o poți vota, dar o poți ascunde de pe profilurile publice.
 * - Live: orice urcare/vot/like de la altcineva, pornirea și închiderea votului emit un eveniment, iar noi recitim
 *   lista și votul, pe același flux.
 */

export interface AutorPiesa {
  id: string;
  numeComplet: string;
  numeAfisat?: string | null;
  nrBangere: number;
  rol?: string | null;
  executiv?: boolean;
  /** Echipa BBT trecută pe piesă doar cu numele (4 dec 2026): fără insigna de Banger. */
  doarNume?: boolean;
}

export interface Piesa {
  id: string;
  title: string;
  url: string;
  /** Artwork-ul piesei. Piesele de dinainte de 22 nov 2026 n-au, și cad pe imaginea taberei. */
  coverUrl?: string | null;
  /** Sesiunea în care s-a lucrat: cardul sesiunii își arată piesele după ea. */
  sessionId?: string | null;
  duration: number | null;
  isBanger: boolean;
  ascunsa: boolean;
  studio: number | null;
  uploadedBy: { id: string; numeComplet: string; numeAfisat?: string | null };
  /** `null` cât clasamentul e ascuns: votul e deschis și omul încă n-a votat (21 nov 2026). */
  nrVoturi: number | null;
  votulMeu: boolean;
  nrLikes: number;
  amDatLike: boolean;
  esteEchipaMea: boolean;
  /** Autorii pot pune alt MP3 pe piesă până se termină tabăra (26 nov 2026). Regula e în admin; lipsă = admin vechi = nu. */
  poateInlocui?: boolean;
  /** Butonul „Descarcă” (6 dec 2026): cine a urcat piesa și autorii ei. Lipsă = admin vechi = fără buton. */
  poateDescarca?: boolean;
  /** `rol` + `executiv` (29 nov 2026): pastila fiecărui autor; producătorul executiv vine ultimul. */
  contributori?: AutorPiesa[];
  echipa?: AutorPiesa[];
  /** Volumul egalat (6 dec 2026): factorul 0,2-1 al piesei, vezi `volumEgalat.ts`. Lipsă = 1 (admin vechi). */
  corectieVolum?: number | null;
  /** Adresa semnată care expiră și biletul care cere alta (8 dec 2026), vezi `muzica/adresaPiesa.ts`. */
  urlExpiraLa?: string | null;
  biletRedare?: string | null;
}

export interface SesiunePentruUrcare {
  id: string;
  numar: number;
  studio: { numar: number };
}

export interface Coleg {
  id: string;
  numeComplet: string;
  /** Numele de scenă: după el se caută autorii piesei (22 nov 2026). */
  numeAfisat?: string | null;
  avatarUrl?: string | null;
  /** Unde duce apăsarea pe om (25 nov 2026): profilul scurt din Community, altfel profilul public de pe site. */
  stoatUserId?: string | null;
  username?: string | null;
  roles: string[];
  /** Cercul de nivel din jurul pozei (2 dec 2026). Lipsește la profilul privat și la un admin mai vechi. */
  inel?: CheieInel | null;
}

const prenume = (n: string) => n.split(" ")[0];
/** Oamenii pieselor: numele de scenă, iar fără el doar prenumele (29 nov 2026), ca pe site și în aplicație. */
export const numeAutor = (p: {
  numeComplet: string;
  numeAfisat?: string | null;
}) => p.numeAfisat?.trim() || prenume(p.numeComplet);

/** Piesa taberei, cum o vrea playerul comun (`muzica/player.ts`). `coperta` = artwork-ul sau, la piesele vechi, afișul. */
export const piesaRedata = (
  p: Piesa,
  coperta: string | null,
  numeTabara: string,
): PiesaRedata => ({
  id: p.id,
  titlu: p.title,
  url: p.url,
  coperta,
  durata: p.duration,
  sursa: numeTabara,
  // Pe ecranul blocat (7 dec 2026): aceiași oameni ca pe cardul piesei, cu numele de pe card.
  autori: (p.contributori ?? p.echipa ?? []).map(numeAutor).join(", ") || null,
  corectieVolum: p.corectieVolum,
  urlExpiraLa: p.urlExpiraLa,
  biletRedare: p.biletRedare,
});

/** „3:07". */
function durataText(secunde: number) {
  const s = Math.max(0, Math.round(secunde));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Playlist(props: {
  campId: string;
  /** Starea votului din `info`, până răspunde `vot-party`. Lipsă = admin mai vechi. */
  stareVot?: StareVot;
  /** Din `info` (7 dec 2026): felul votului și fereastra lui, până răspunde `vot-party`. */
  felVot?: FelVot | null;
  dataEnd: string;
  deLaInfo?: string | null;
  panaLaInfo?: string | null;
  /** Doar participanții votează; producătorul executiv și echipa văd votul (serverul cere înscrierea plătită). */
  votant: boolean;
  initiale: Piesa[];
  /** Coperta de arătat: artwork-ul piesei sau, la piesele vechi, imaginea taberei. */
  coperta: (p: Piesa) => string | null;
  /** Sub titlu, în bara de redare. */
  numeTabara: string;
  /** Duce la fila Sesiuni, de unde se încarcă piesele. */
  laSesiuni: () => void;
}) {
  const sesiune = useSesiune();

  const [piese, setPiese] = createSignal<Piesa[]>(props.initiale);

  async function reincarca() {
    try {
      setPiese(
        await cerereCont<Piesa[]>(
          sesiune(),
          `/api/public/camps/${props.campId}/playlist`,
        ),
      );
    } catch {
      // refetch tăcut: următorul eveniment reîncearcă oricum
    }
  }

  // Tabăra nu se schimbă cât pagina e deschisă (alt id = altă montare). Fluxul playlistului îl ține votul și tot el
  // reia lista, ca să nu fie două conexiuni.
  const {
    vot,
    acum,
    reincarca: reiaVotul,
  } = useVotParty({
    campId: () => props.campId,
    activ: () => true,
    urmareste: () => true,
    laSchimbare: reincarca,
  });
  const stareVot = (): StareVot => vot()?.stare ?? props.stareVot ?? "nepornit";
  const deschideLa = () => vot()?.deschideLa ?? props.deLaInfo ?? null;
  const seInchideLa = () => vot()?.seInchideLa ?? props.panaLaInfo ?? null;
  // Ca în fila Info: „Votul începe…” doar din ziua party-ului.
  const asteaptaVotul = () =>
    stareVot() === "nepornit" &&
    (vot()?.fel ?? props.felVot) === "dupaParty" &&
    !!deschideLa() &&
    Date.now() >= Date.parse(props.dataEnd);
  const votulMeu = () =>
    vot()?.votulMeu ?? piese().find((p) => p.votulMeu)?.id ?? null;
  const titluVotat = () => {
    const id = votulMeu();
    return (
      piese().find((p) => p.id === id)?.title ??
      vot()?.piese.find((p) => p.id === id)?.titlu ??
      ""
    );
  };
  const [deVotat, setDeVotat] = createSignal<Piesa | null>(null);

  const schimba = (id: string, f: (p: Piesa) => Piesa) =>
    setPiese((l) => l.map((p) => (p.id === id ? f(p) : p)));

  // Playerul comun al hub-ului (7 dec 2026): piesa pornită aici cântă mai departe după ieșirea din tabără, cu bara mică de
  // jos. Coada = lista de pe ecran, în ordinea ei, ca în aplicație.
  const deCantat = () =>
    piese().map((p) => piesaRedata(p, props.coperta(p), props.numeTabara));
  const comuta = (p: Piesa) => {
    const lista = deCantat();
    apasa(
      lista.find((x) => x.id === p.id) ??
        piesaRedata(p, props.coperta(p), props.numeTabara),
      lista,
    );
  };

  return (
    <div style={{ display: "flex", "flex-direction": "column", gap: "12px" }}>
      <Show when={asteaptaVotul()}>
        <Card
          style={{
            padding: "16px",
            display: "flex",
            "flex-direction": "column",
            gap: "8px",
          }}
        >
          <p style={TITLU_VOT}>
            Votul de Banger începe {candVot(deschideLa()!, acum())}
          </p>
          <Show when={props.votant}>
            <p style={{ margin: 0, color: C.stins, "font-size": "16px" }}>
              Primești o notificare și un email când se deschide.
            </p>
          </Show>
        </Card>
      </Show>
      <Show when={stareVot() === "deschis"}>
        <Card
          style={{
            padding: "16px",
            display: "flex",
            "flex-direction": "column",
            gap: "12px",
          }}
        >
          <p style={TITLU_VOT}>Votul de Banger</p>
          <Show
            when={votulMeu()}
            fallback={
              <>
                <p style={{ margin: 0, color: C.stins, "font-size": "16px" }}>
                  {seInchideLa()
                    ? `${props.votant ? "Poți vota" : "Votul e deschis"} până ${candVot(seInchideLa()!, acum(), { cuData: true })}.`
                    : "Votul e deschis."}
                  {props.votant
                    ? " Ai un singur vot și nu-l mai poți schimba."
                    : " Câștigătorul se anunță atunci."}
                </p>
                <CatiAuVotat vot={vot()} />
                <p style={{ margin: "6px 0 0", color: C.stins, "font-size": "16px" }}>
                  Voturile se văd după ce se închide votul.
                </p>
              </>
            }
          >
            {/* ⚠️ Fără bare și fără cifre după vot (7 dec 2026): până pe 7 dec cine votase vedea barele live. Votul ține
                două zile, iar rezultatul s-ar fi scurs pe grup și ultimii ar fi votat după cine conduce. */}
            <AiVotat
              titlu={titluVotat()}
              anuntLa={seInchideLa() ? candVot(seInchideLa()!, acum()) : null}
            />
          </Show>
        </Card>
      </Show>
      <Show when={stareVot() === "inchis"}>
        <div
          style={{
            padding: "18px",
            "border-radius": "28px",
            background: C.rozDeschis,
            display: "flex",
            "flex-direction": "column",
            gap: "8px",
          }}
        >
          <p
            style={{
              margin: 0,
              color: C.text,
              "font-size": "18px",
              "font-weight": 700,
            }}
          >
            Votul s-a închis
          </p>
          <RezultatVot
            vot={vot()}
            coperta={(songId, coverUrl) => {
              const p = piese().find((x) => x.id === songId);
              return coverUrl ?? (p ? props.coperta(p) : null);
            }}
          />
        </div>
      </Show>
      <p
        style={{
          margin: 0,
          padding: "16px",
          "border-radius": "24px",
          background: C.foaie,
          color: C.text,
          "font-size": "16px",
        }}
      >
        Piesele se încarcă din sesiunea în care ai lucrat la ele.{" "}
        <button
          type="button"
          onClick={() => props.laSesiuni()}
          style={{
            padding: 0,
            border: 0,
            background: "transparent",
            color: C.text,
            "font-family": "inherit",
            "font-size": "16px",
            "font-weight": 600,
            "text-decoration": "underline",
            "text-underline-offset": "4px",
            cursor: "pointer",
          }}
        >
          Mergi la Sesiuni
        </button>
      </p>
      <Show
        when={piese().length}
        fallback={
          <StareGoala
            titlu="Nicio piesă încă"
            text="Piesele din studio apar aici, cu voturile lor."
          />
        }
      >
        <For each={piese()}>
          {(p) => (
            <CardPiesa
              piesa={p}
              coperta={props.coperta(p)}
              laPlay={() => comuta(p)}
              votulMeu={votulMeu() === p.id}
              poateVota={
                stareVot() === "deschis" &&
                props.votant &&
                !votulMeu() &&
                !p.ascunsa
              }
              laAlege={() => setDeVotat(p)}
              laLike={(amDatLike, nrLikes) =>
                schimba(p.id, (x) => ({ ...x, amDatLike, nrLikes }))
              }
              laAscuns={(ascunsa) => schimba(p.id, (x) => ({ ...x, ascunsa }))}
            />
          )}
        </For>
      </Show>
      <Show when={deVotat()}>
        {(p) => (
          <FereastraVot
            piesa={{
              id: p().id,
              titlu: p().title,
              coperta: props.coperta(p()),
            }}
            laInchidere={() => setDeVotat(null)}
            laVotat={(r) => {
              setDeVotat(null);
              setPiese((l) =>
                l.map((x) => ({
                  ...x,
                  // ⚠️ Din 7 dec 2026 serverul trimite `voturi: {}` cât e votul deschis: `voturi[id] ?? 0` ar fi pus
                  // „0” peste tot. Cu voturile ascunse, contorul rămâne `null` (nu se arată).
                  nrVoturi: r.voturiAscunse ? null : (r.voturi[x.id] ?? 0),
                  votulMeu: x.id === r.votulMeu,
                })),
              );
              void reiaVotul();
            }}
            // 409: votase deja (de pe alt aparat sau de la laptopul echipei) ori votul s-a închis între timp. Fără
            // eroare: pagina își reia starea și arată ce e adevărat acum.
            laRefuzat={() => {
              setDeVotat(null);
              void reiaVotul();
              void reincarca();
            }}
          />
        )}
      </Show>
    </div>
  );
}

function CardPiesa(props: {
  piesa: Piesa;
  coperta: string | null;
  laPlay: () => void;
  /** Piesa pe care a votat omul. */
  votulMeu: boolean;
  /** Votul e deschis, omul încă n-a votat și piesa e în concurs: butonul deschide confirmarea. */
  poateVota: boolean;
  laAlege: () => void;
  laLike: (amDatLike: boolean, nrLikes: number) => void;
  laAscuns: (ascunsa: boolean) => void;
}) {
  const sesiune = useSesiune();
  const p = () => props.piesa;
  const membri = () => p().contributori ?? p().echipa ?? [];
  // Piesa e cea din playerul comun (cântă sau stă pe pauză): cardul își arată progresul.
  const activa = () => muzica.curenta()?.id === p().id;
  const canta = () => activa() && muzica.canta();

  async function like() {
    const inainte = { amDatLike: p().amDatLike, nrLikes: p().nrLikes };
    const nou = !inainte.amDatLike;
    props.laLike(nou, inainte.nrLikes + (nou ? 1 : -1)); // optimist
    try {
      const r = await cerereCont<{ liked: boolean; nrLikes: number }>(
        sesiune(),
        `/api/public/songs/${p().id}/like`,
        { method: "POST" },
      );
      props.laLike(r.liked, r.nrLikes);
    } catch {
      props.laLike(inainte.amDatLike, inainte.nrLikes);
    }
  }

  const [eroareDescarcare, setEroareDescarcare] = createSignal<string | null>(null);

  async function ascunde() {
    const nou = !p().ascunsa;
    props.laAscuns(nou); // optimist, se revine dacă serverul refuză
    try {
      await cerereCont(sesiune(), `/api/public/songs/${p().id}`, {
        method: "PATCH",
        body: JSON.stringify({ ascunsa: nou }),
      });
    } catch {
      props.laAscuns(!nou);
    }
  }

  return (
    <Card
      style={{
        padding: "14px 16px",
        display: "flex",
        "flex-direction": "column",
        gap: "10px",
      }}
    >
      <div style={{ display: "flex", "align-items": "center", gap: "12px" }}>
        {/* Play-ul în fața copertei, ca în aplicație (7 dec 2026). Până atunci, controalele native ale browserului sub card. */}
        <button
          type="button"
          class="bbt-moale"
          onClick={() => props.laPlay()}
          aria-label={canta() ? `Pauză, ${p().title}` : `Ascultă ${p().title}`}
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
            opacity: activa() && muzica.seIncarca() ? 0.6 : 1,
          }}
        >
          <Symbol size={18}>{canta() ? "pause" : "play_arrow"}</Symbol>
        </button>
        <Show
          when={props.coperta}
          fallback={
            <span
              style={{
                width: "56px",
                height: "56px",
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
                width: "56px",
                height: "56px",
                "border-radius": "12px",
                "object-fit": "cover",
                "flex-shrink": 0,
              }}
            />
          )}
        </Show>
        <div
          style={{
            display: "flex",
            "flex-direction": "column",
            gap: "4px",
            "min-width": 0,
            flex: 1,
          }}
        >
          <div
            style={{
              display: "flex",
              "align-items": "center",
              gap: "10px",
              "flex-wrap": "wrap",
            }}
          >
            <p
              style={{
                margin: 0,
                color: C.text,
                "font-weight": 700,
                "font-size": "16px",
              }}
            >
              {p().title}
            </p>
            <Show when={p().isBanger}>
              <span
                style={{
                  padding: "2px 8px",
                  "border-radius": "999px",
                  background: C.camps,
                  color: "#000",
                  "font-size": "14px",
                  "font-weight": 700,
                }}
              >
                Banger
              </span>
            </Show>
          </div>
          <div
            style={{
              display: "flex",
              "flex-wrap": "wrap",
              gap: "4px 12px",
              color: C.slab,
              "font-size": "14px",
            }}
          >
            <Show when={p().studio != null}>
              <span>Studio {p().studio}</span>
            </Show>
            <span>Urcată de {numeAutor(p().uploadedBy)}</span>
            {/* `null` = clasamentul ascuns cât e votul deschis, pentru toți (7 dec 2026; 21 nov – 7 dec doar cât omul n-a
                votat): nu arătăm nici „Fără voturi încă”. */}
            <Show when={p().nrVoturi !== null}>
              <span
                style={{
                  color: (p().nrVoturi ?? 0) > 0 ? C.text : C.slab,
                  "font-weight": (p().nrVoturi ?? 0) > 0 ? 600 : 400,
                }}
              >
                {(p().nrVoturi ?? 0) > 0
                  ? `${p().nrVoturi} ${p().nrVoturi === 1 ? "vot" : "voturi"}`
                  : "Fără voturi încă"}
              </span>
            </Show>
          </div>
        </div>
      </div>
      <Show when={membri().length}>
        <div style={{ display: "flex", "flex-wrap": "wrap", gap: "6px 12px" }}>
          <For each={membri()}>
            {(m) => (
              <span
                style={{
                  display: "inline-flex",
                  "align-items": "center",
                  gap: "6px",
                  color: C.stins,
                  "font-size": "14px",
                }}
              >
                {numeAutor(m)}
                {/* Pastila rolului, ca pe profil (29 nov 2026, varianta C). */}
                <PastilaRol rol={m.rol} executiv={m.executiv} />
                {/* Fără insignă la echipa trecută doar cu numele: Big Banger-ul e al autorilor. */}
                <Show when={p().isBanger && !m.doarNume}>
                  <InsignaBanger nr={m.nrBangere} />
                </Show>
              </span>
            )}
          </For>
        </div>
      </Show>
      {/* Progresul, doar pe piesa din player. Volumul e cel din bara mare și din „Piesele mele”, egalat pe piesă. */}
      <Show when={activa()}>
        <div style={{ display: "flex", "align-items": "center", gap: "8px" }}>
          <input
            type="range"
            aria-label="Sari în piesă"
            min="0"
            max={muzica.lungime() || 1}
            step="1"
            value={muzica.pozitie()}
            onInput={(e) => sari(Number(e.currentTarget.value))}
            style={{
              flex: 1,
              "min-width": 0,
              margin: 0,
              "accent-color": C.negru,
              cursor: "pointer",
            }}
          />
          <span
            style={{
              "flex-shrink": 0,
              color: C.stins,
              "font-size": "14px",
              "font-variant-numeric": "tabular-nums",
            }}
          >
            {durataText(muzica.pozitie())}
            {muzica.lungime() > 0 ? ` / ${durataText(muzica.lungime())}` : ""}
          </span>
        </div>
      </Show>
      <div
        style={{
          display: "flex",
          "align-items": "center",
          "justify-content": "space-between",
          gap: "10px",
          "flex-wrap": "wrap",
        }}
      >
        <Show
          when={!p().esteEchipaMea}
          fallback={
            <span style={{ color: C.slab, "font-size": "14px" }}>
              Piesa ta, n-o poți vota
            </span>
          }
        >
          <Show
            when={!props.votulMeu}
            fallback={
              <span
                style={{
                  display: "inline-flex",
                  "align-items": "center",
                  gap: "6px",
                  height: "34px",
                  padding: "0 14px",
                  "border-radius": "999px",
                  background: C.camps,
                  color: "#000",
                  "font-size": "14px",
                  "font-weight": 700,
                }}
              >
                <Symbol size={14}>bolt</Symbol>
                Votul tău
              </span>
            }
          >
            {/* Votul e final: butonul deschide confirmarea, nu votează pe loc. */}
            <Show when={props.poateVota} fallback={<span />}>
              <button
                type="button"
                onClick={() => props.laAlege()}
                title="Un singur vot de Banger pe tabără, final"
                style={{
                  display: "inline-flex",
                  "align-items": "center",
                  gap: "6px",
                  height: "34px",
                  padding: "0 14px",
                  "border-radius": "999px",
                  border: "0",
                  background: C.fundal,
                  color: C.text,
                  "font-family": "inherit",
                  "font-size": "14px",
                  "font-weight": 700,
                  cursor: "pointer",
                }}
              >
                <Symbol size={14}>bolt</Symbol>
                Votează Banger
              </button>
            </Show>
          </Show>
        </Show>
        <div style={{ display: "flex", "align-items": "center", gap: "6px" }}>
          <Show when={p().poateDescarca}>
            <ButonDescarcaPiesa songId={p().id} laEroare={setEroareDescarcare} />
          </Show>
          <Show when={p().esteEchipaMea}>
            <button
              type="button"
              onClick={ascunde}
              title={
                p().ascunsa
                  ? "Arat-o din nou pe profilurile publice"
                  : "Ascunde-o de pe profilurile publice"
              }
              style={{
                display: "inline-flex",
                "align-items": "center",
                gap: "6px",
                height: "34px",
                padding: "0 12px",
                "border-radius": "999px",
                border: `1px solid ${C.linie}`,
                background: "transparent",
                color: C.stins,
                "font-family": "inherit",
                "font-size": "14px",
                cursor: "pointer",
              }}
            >
              <Symbol size={14}>
                {p().ascunsa ? "visibility_off" : "visibility"}
              </Symbol>
              {p().ascunsa ? "Ascunsă" : "Pe profil"}
            </button>
          </Show>
          <button
            type="button"
            onClick={like}
            aria-label={p().amDatLike ? "Nu-mi mai place" : "Îmi place"}
            style={{
              display: "inline-flex",
              "align-items": "center",
              gap: "5px",
              height: "34px",
              padding: "0 10px",
              "border-radius": "999px",
              border: "0",
              background: "transparent",
              color: p().amDatLike ? C.rosu : C.stins,
              "font-family": "inherit",
              "font-size": "14px",
              "font-weight": 600,
              cursor: "pointer",
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill={p().amDatLike ? "currentColor" : "none"}
              stroke="currentColor"
              stroke-width="2"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
            <Show when={p().nrLikes > 0}>{p().nrLikes}</Show>
          </button>
        </div>
      </div>
      <Show when={eroareDescarcare()}>
        <span role="alert" style={{ color: C.rosu, "font-size": "14px" }}>
          {eroareDescarcare()}
        </span>
      </Show>
    </Card>
  );
}

/** Insigna de Banger a unui om, după câte a câștigat. Culorile = `website/src/components/BangerBadge.tsx`. */
function InsignaBanger(props: { nr: number }) {
  const t = () => tierPentruNumar(props.nr);
  const stil = () =>
    ({
      none: { bg: C.fundal, text: C.stins },
      bronze: { bg: "#CD7F32", text: C.peNegru },
      silver: { bg: "#C0C0C0", text: "#000" },
      diamond: {
        bg: "linear-gradient(to right, #4DA2FF, #55DB9C)",
        text: "#000",
      },
    })[t().tier as "none" | "bronze" | "silver" | "diamond"] ?? {
      bg: C.camps,
      text: "#000",
    };
  return (
    <span
      style={{
        padding: "1px 6px",
        "border-radius": "999px",
        background: stil().bg,
        color: stil().text,
        "font-size": "14px",
        "font-weight": 700,
      }}
    >
      {t().nume}
      {t().cuContor ? ` ×${props.nr}` : ""}
    </span>
  );
}

const TITLU_VOT = {
  margin: 0,
  color: C.text,
  "font-size": "18px",
  "font-weight": 700,
} as const;
