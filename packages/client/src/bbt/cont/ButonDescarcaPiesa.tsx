import { createSignal } from "solid-js";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EroareCont, raspunsCont } from "../tokenBbt";

import { useSesiune } from "./date";
import { C } from "./ui";

/**
 * „Descarcă piesa” (6 dec 2026, varianta A aleasă de user: doar iconița, lângă ochiul de ascundere). Doar autorii o văd:
 * `poateDescarca` în fila Piese a taberei, iar în „Piesele mele” toate piesele sunt ale omului. Ca în aplicație.
 *
 * Fișierul vine de la admin cu titlul, artiștii, tabăra și coperta scrise în el (`admin/lib/etichetePiesa.ts`) și se
 * salvează prin blob + `<a download>`, cu numele dat de server. Nu printr-o navigare spre adresa piesei: o eroare ar fi
 * înlocuit hub-ul cu un JSON. Aplicația dă fișierul prin meniul de partajare al telefonului; în browser nu e nevoie.
 */
export function ButonDescarcaPiesa(props: {
  songId: string;
  laEroare: (mesaj: string | null) => void;
}) {
  const sesiune = useSesiune();
  const [lucrez, setLucrez] = createSignal(false);

  async function descarca() {
    if (lucrez()) return;
    setLucrez(true);
    props.laEroare(null);
    try {
      const r = await raspunsCont(sesiune(), `/api/public/songs/${props.songId}/descarca`);
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = numeDinAntet(r.headers.get("content-disposition")) ?? "Piesa.mp3";
      document.body.appendChild(a);
      a.click();
      a.remove();
      // ⚠️ Un minut, nu pe loc: Safari de pe iPhone deschide blobul DUPĂ ce `click()` s-a întors.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      props.laEroare(
        e instanceof EroareCont ? e.message : "Piesa n-a putut fi descărcată. Încearcă din nou.",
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
      aria-label="Descarcă piesa"
      style={{
        display: "inline-flex",
        "align-items": "center",
        "justify-content": "center",
        width: "34px",
        height: "34px",
        "flex-shrink": 0,
        "border-radius": "999px",
        border: `1px solid ${C.linie}`,
        background: "transparent",
        // 8 dec 2026, userul: „fă iconița mai vizibilă”. Săgeata era gri, de 16: acum neagră, de 20, ca pe site.
        color: C.text,
        cursor: lucrez() ? "progress" : "pointer",
        opacity: lucrez() ? 0.5 : 1,
      }}
    >
      {/* Clepsidra cât vine fișierul (până la 15 MB): doar estompat, butonul nu spunea că lucrează. Hub-ul n-are rotiță. */}
      <Symbol size={20}>{lucrez() ? "hourglass_empty" : "download"}</Symbol>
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
