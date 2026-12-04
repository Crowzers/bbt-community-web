import { For, Show, createSignal } from "solid-js";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { BBT_SITE_URL } from "../config";
import { useEtichete } from "./Setari";
import { C } from "./ui";

/**
 * Omul, cum îl arată cardul mic. Aceeași formă ca pe site (`website/src/components/CardOm.tsx`) și în aplicație
 * (`mobil/src/ui/CardOm.tsx`): numele e deja ales de cel care pune cardul.
 */
export interface OmCard {
  id: string;
  nume: string;
  avatarUrl?: string | null;
  /** Slug-ul rolului („sound_engineer”). */
  rol?: string | null;
  /** Deschide profilul scurt din Community. Lipsește la cine n-a intrat încă în Community. */
  stoatUserId?: string | null;
  /** Doar la profilurile publice: rezerva când omul n-are cont în Community, duce la profilul de pe site. */
  username?: string | null;
}

/**
 * Culoarea fiecărui rol, aceeași ca pe site (`CULORI_ROL` din `website/src/app/[limba]/u/[username]/stil.ts`) și ca în
 * mini-profil (`MiniProfil.tsx`, care își ține încă propria copie). Foaia e albă, deci valorile de zi.
 * ⚠️ 25 nov 2026, userul: rolurile în afara verdelui, galbenului și roșului (culori de alertă), fără portocaliu, cu
 * contrast bun pe alb și pe negru. Treptele `-deschis` / `-inchis` din `website/src/app/tokens.css` (textul ≥6:1).
 */
const CULORI_ROL: Record<string, { fundal: string; text: string }> = {
  vocalist: { fundal: "#FEE7F5", text: "#942E79" },
  producer: { fundal: "#D4F6F8", text: "#0C6468" },
  dj: { fundal: "#E2F1FE", text: "#025C93" },
  beatmaker: { fundal: "#E9EEFE", text: "#3D4CBF" },
  songwriter: { fundal: "#EEECFF", text: "#633CC5" },
  instrumentist: { fundal: "#E8EFF9", text: "#4B596C" },
  sound_engineer: { fundal: "#FBECDE", text: "#6D543B" },
  other: { fundal: "#F9E8FE", text: "#87319F" },
};
const CULOARE_ROL_IMPLICITA = { fundal: "#F2F4F7", text: "#475467" };
/** Echipa BBT, ca pe site (`echipa` din `stil.ts`): pe ea stă „Prod. executiv” (29 nov 2026). */
const CULOARE_ECHIPA = { fundal: "#FEDCEC", text: "#000000" };

/**
 * Pastila rolului unui autor de piesă (29 nov 2026, userul, varianta C), aceeași ca pe cardul de om. Producătorul executiv
 * al sesiunii primește „Prod. executiv” pe culoarea Echipei BBT. Fără rol, nimic.
 */
export function PastilaRol(props: { rol?: string | null; executiv?: boolean }) {
  const etichete = useEtichete();
  const culoare = () =>
    props.executiv
      ? CULOARE_ECHIPA
      : (CULORI_ROL[props.rol ?? ""] ?? CULOARE_ROL_IMPLICITA);
  const text = () => {
    if (props.executiv) return "Prod. executiv";
    const slug = props.rol ?? "";
    const nume = etichete.data?.roluri[slug];
    if (nume) return nume;
    const curat = slug.replace(/_/g, " ").trim();
    return curat.charAt(0).toUpperCase() + curat.slice(1);
  };
  return (
    <Show when={props.executiv || props.rol}>
      <span
        style={{
          display: "inline-block",
          padding: "2px 10px",
          "border-radius": "999px",
          "font-size": "14px",
          "font-weight": 600,
          background: culoare().fundal,
          color: culoare().text,
          "white-space": "nowrap",
        }}
      >
        {text()}
      </span>
    </Show>
  );
}

/**
 * Ce se întâmplă la apăsare: profilul scurt din Community, altfel profilul de pe site, altfel nimic. Exportat și pentru
 * numele din text (rândul „cu Mihai, Vlad” din cardul „Cazare”).
 */
export function useDeschideOmul() {
  const client = useClient();
  const { openModal } = useModals();
  return async (om: OmCard) => {
    if (om.stoatUserId) {
      try {
        const user = await client().users.fetch(om.stoatUserId);
        // Cu `member`, profilul arată și rolurile din server; cine a ieșit rămâne doar cu profilul.
        const member = await client()
          .servers.toList()[0]
          ?.fetchMember(user)
          .catch(() => undefined);
        openModal({ type: "user_profile", user, member });
        return;
      } catch {
        // Contul din Community nu mai există: cade pe profilul de pe site, dacă e public.
      }
    }
    if (om.username)
      window.open(`${BBT_SITE_URL}/u/${om.username}`, "_blank", "noopener");
  };
}

/**
 * Cardul mic de om (varianta B, aleasă de user pe 25 nov 2026): poza, numele și pastila rolului, cu săgeată.
 * Pornit la colegii de cameră; gândit pentru orice loc unde apare un om. Fără Community și fără profil public se vede,
 * dar nu se apasă, ca pe site.
 */
export function CardOm(props: { om: OmCard }) {
  const etichete = useEtichete();
  const deschide = useDeschideOmul();
  const [apasat, setApasat] = createSignal(false);
  const sePoate = () => !!(props.om.stoatUserId || props.om.username);
  const culoare = () => CULORI_ROL[props.om.rol ?? ""] ?? CULOARE_ROL_IMPLICITA;
  const numeRol = (slug: string) => {
    const nume = etichete.data?.roluri[slug];
    if (nume) return nume;
    const curat = slug.replace(/_/g, " ").trim();
    return curat.charAt(0).toUpperCase() + curat.slice(1);
  };

  return (
    <div
      role={sePoate() ? "button" : undefined}
      tabIndex={sePoate() ? 0 : undefined}
      onClick={() => sePoate() && void deschide(props.om)}
      onKeyDown={(e) => {
        if (sePoate() && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          void deschide(props.om);
        }
      }}
      onPointerEnter={() => setApasat(true)}
      onPointerLeave={() => setApasat(false)}
      style={{
        display: "flex",
        "align-items": "center",
        gap: "12px",
        padding: "10px 14px",
        cursor: sePoate() ? "pointer" : "default",
        background: sePoate() && apasat() ? C.foaieTare : "transparent",
        transition: "background 120ms",
      }}
    >
      <Show
        when={props.om.avatarUrl}
        fallback={
          <div
            style={{
              width: "40px",
              height: "40px",
              "border-radius": "50%",
              background: C.negru,
              color: C.peNegru,
              display: "flex",
              "align-items": "center",
              "justify-content": "center",
              "font-size": "15px",
              "font-weight": 600,
              "flex-shrink": 0,
            }}
          >
            {(props.om.nume[0] ?? "?").toUpperCase()}
          </div>
        }
      >
        <img
          src={props.om.avatarUrl!}
          alt=""
          style={{
            width: "40px",
            height: "40px",
            "border-radius": "50%",
            "object-fit": "cover",
            "flex-shrink": 0,
          }}
        />
      </Show>
      <div style={{ flex: 1, "min-width": 0 }}>
        <p
          style={{
            margin: 0,
            color: C.text,
            "font-size": "16px",
            "font-weight": 600,
            overflow: "hidden",
            "text-overflow": "ellipsis",
            "white-space": "nowrap",
          }}
        >
          {props.om.nume}
        </p>
        <Show when={props.om.rol}>
          <span
            style={{
              display: "inline-block",
              "margin-top": "4px",
              padding: "2px 10px",
              "border-radius": "999px",
              "font-size": "14px",
              "font-weight": 600,
              background: culoare().fundal,
              color: culoare().text,
              "white-space": "nowrap",
            }}
          >
            {numeRol(props.om.rol!)}
          </span>
        </Show>
      </div>
      <Show when={sePoate()}>
        <span style={{ color: C.slab, display: "flex" }}>
          <Symbol size={20}>chevron_right</Symbol>
        </span>
      </Show>
    </div>
  );
}

/**
 * Numele unor oameni în text, despărțite de virgulă („cu Mihai, Vlad”, colegii din sesiune). Cine se poate deschide e
 * îngroșat și se apasă (25 nov 2026, ca pe site); restul rămâne text. `eu` = id-ul omului din cont, scris „tu”, fără click.
 */
export function NumeOameni(props: { oameni: OmCard[]; eu?: string; si?: string }) {
  const deschide = useDeschideOmul();
  return (
    <For each={props.oameni}>
      {(om, i) => (
        <>
          {/* `si` (4 dec 2026): „cu FRAXU și Nomad” la producătorii executivi; restul listelor rămân cu virgulă. */}
          {i() > 0 &&
            (props.si && i() === props.oameni.length - 1
              ? ` ${props.si} `
              : ", ")}
          <Show
            when={om.id !== props.eu && (om.stoatUserId || om.username)}
            fallback={<>{om.id === props.eu ? "tu" : om.nume}</>}
          >
            <button
              type="button"
              onClick={() => void deschide(om)}
              style={{
                all: "unset",
                cursor: "pointer",
                color: C.text,
                "font-weight": 600,
              }}
            >
              {om.nume}
            </button>
          </Show>
        </>
      )}
    </For>
  );
}

/** Lista albă în care stau cardurile, cu linie între ele, ca pe site (alb pe cardul gri, ca la Colabs). */
export function ListaOameni(props: { oameni: OmCard[] }) {
  return (
    <div
      style={{
        display: "flex",
        "flex-direction": "column",
        background: C.fundal,
        "border-radius": "16px",
        overflow: "hidden",
      }}
    >
      <For each={props.oameni}>
        {(om, i) => (
          <div style={{ "border-top": i() ? `1px solid ${C.linie}` : "none" }}>
            <CardOm om={om} />
          </div>
        )}
      </For>
    </div>
  );
}
