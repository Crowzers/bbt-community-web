import { createSignal } from "solid-js";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EroareCont, raspunsCont } from "../tokenBbt";

import { useSesiune } from "./date";
import { butonMic } from "./tabara/DecupajPatrat";
import { C } from "./ui";

/**
 * „Descarcă piesa” (6 dec 2026). Doar autorii o văd: `poateDescarca` în fila Piese a taberei și, din 9 dec 2026, pe piesa
 * din cardul sesiunii (userul: „să punem butonul de download și pe sesiuni la piesele lor”), iar în „Piesele mele” toate
 * piesele sunt ale omului. Ca în aplicație.
 *
 * Fișierul vine de la admin cu titlul, artiștii, tabăra și coperta scrise în el (`admin/lib/etichetePiesa.ts`) și se
 * salvează prin blob + `<a download>`, cu numele dat de server. Nu printr-o navigare spre adresa piesei: o eroare ar fi
 * înlocuit hub-ul cu un JSON. Aplicația dă fișierul prin meniul de partajare al telefonului; în browser nu e nevoie.
 */
export function ButonDescarcaPiesa(props: {
  songId: string;
  laEroare: (mesaj: string | null) => void;
  /**
   * Cât toată lățimea care i se dă, cu iconița și textul la mijloc (9 dec 2026, userul: „pe mobil, butonul de download să
   * fie cât tot cardul, centrat”). Doar pe piesa din cardul sesiunii, pe ecran îngust; lângă „Modifică” împart rândul egal.
   * În Playlist și în „Piesele mele” rămâne mic (userul n-a cerut acolo).
   */
  lat?: boolean;
}) {
  const sesiune = useSesiune();
  const [lucrez, setLucrez] = createSignal(false);

  async function descarca() {
    if (lucrez()) return;
    setLucrez(true);
    props.laEroare(null);
    try {
      const r = await raspunsCont(
        sesiune(),
        `/api/public/songs/${props.songId}/descarca`,
      );
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download =
        numeDinAntet(r.headers.get("content-disposition")) ?? "Piesa.mp3";
      document.body.appendChild(a);
      a.click();
      a.remove();
      // ⚠️ Un minut, nu pe loc: Safari de pe iPhone deschide blobul DUPĂ ce `click()` s-a întors.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      props.laEroare(
        e instanceof EroareCont
          ? e.message
          : "Piesa n-a putut fi descărcată. Încearcă din nou.",
      );
    } finally {
      setLucrez(false);
    }
  }

  return (
    <button
      type="button"
      onClick={descarca}
      disabled={lucrez()}
      title="Descarcă piesa"
      // 9 dec 2026, userul: „să scrie download pe buton lângă iconul de download”. Iconița singură (varianta A din 6 dec,
      // apoi cercul cu contur din 8 dec, după „fă iconița mai vizibilă”) nu se înțelegea. Cuvântul e „Download”, cum l-a
      // scris userul, nu „Descarcă”. Butonul mic alb cu contur (`butonMic("alb")`), cel secundar din hub: nu roz, rozul e
      // acțiunea principală, iar lângă „Modifică” (negru) din sesiune descărcarea rămâne a doua. Ca pe site.
      style={{
        ...butonMic("alb"),
        // Contur închis și gros, nu griul de 1 px din `butonMic("alb")` (9 dec 2026): ca pe site, în aplicație și pe PC.
        border: `1.5px solid ${C.text}`,
        background: "transparent",
        color: C.text,
        "flex-shrink": 0,
        ...(props.lat ? { flex: "1 1 0", "min-width": 0 } : {}),
        // Fără estompare cât lucrează (9 dec 2026): textul nu primește opacitate. Clepsidra arată că lucrează, iar
        // `disabled` oprește a doua apăsare.
        cursor: lucrez() ? "progress" : "pointer",
      }}
    >
      {/* Clepsidra cât vine fișierul (până la 15 MB): doar estomparea nu spunea că lucrează. Hub-ul n-are rotiță. */}
      <Symbol size={18}>{lucrez() ? "hourglass_empty" : "download"}</Symbol>
      Download
    </button>
  );
}

/** Numele din `filename*=UTF-8''…` (cu diacritice), altfel din `filename="…"`. */
function numeDinAntet(antet: string | null): string | null {
  if (!antet) return null;
  const utf = /filename\*=UTF-8''([^;]+)/i.exec(antet);
  if (utf) {
    try {
      return decodeURIComponent(utf[1]);
    } catch {
      /* cade pe varianta ASCII */
    }
  }
  return /filename="([^"]+)"/i.exec(antet)?.[1] ?? null;
}
