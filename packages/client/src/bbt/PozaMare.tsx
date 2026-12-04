import { Show, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Poza de profil a cuiva, mare, peste mini-profil (varianta A din schițe, 4 dec 2026): pătrată cu colțuri rotunjite, pe
 * fundal închis, numele dedesubt. Pătrat, nu cerc: cercul taie colțurile, iar la mărimea asta se vede ce lipsește. Fără
 * inel: inelul ține de profil, nu de poză. Se închide cu X, cu click pe fundal, cu Esc sau, pe telefon, tras în jos.
 *
 * ⚠️ Mini-profilul de pe desktop e un popover care se închide la orice `pointerdown` ajuns la `document`
 * (`FloatingManager`), iar Esc închide și el popover-ul și dialogul de pe telefon. De aceea `pointerdown` se oprește
 * aici, iar Esc e prins în faza de captură: închide doar poza, iar profilul rămâne deschis dedesubt.
 *
 * În aplicație, același comportament: `BBT Platform/mobil/src/fir/PozaMare.tsx`.
 */
export function PozaMare(props: {
  /** Originalul (`avatar.originalUrl`), nu varianta mică din liste: întinsă la 480 ar ieși încețoșată. */
  url: string;
  nume: string;
  username?: string;
  onClose: () => void;
}) {
  const [aparut, setAparut] = createSignal(false);
  const [tras, setTras] = createSignal(0);
  let start: number | undefined;
  // O tragere care a revenit nu se termină cu închiderea, deși degetul ridicat dă și un `click`.
  let aTras = false;

  function laTasta(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    e.preventDefault();
    props.onClose();
  }

  onMount(() => {
    window.addEventListener("keydown", laTasta, true);
    requestAnimationFrame(() => setAparut(true));
  });
  onCleanup(() => window.removeEventListener("keydown", laTasta, true));

  // Tras în jos, doar cu degetul (pe desktop, mouse-ul închide cu click). Ca foaia din aplicație: peste 90 px se închide.
  function jos(e: PointerEvent) {
    e.stopPropagation();
    if (e.pointerType === "touch") start = e.clientY;
  }
  function misca(e: PointerEvent) {
    if (start === undefined) return;
    const d = Math.max(0, e.clientY - start);
    if (d > 8) aTras = true;
    setTras(d);
  }
  function sus() {
    if (start === undefined) return;
    start = undefined;
    if (tras() > 90) props.onClose();
    else setTras(0);
  }

  const latura = "min(calc(100vw - 48px), calc(100dvh - 240px), 480px)";

  return (
    <Portal mount={document.getElementById("floating")!}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Poza lui ${props.nume}`}
        on:pointerdown={jos}
        onPointerMove={misca}
        onPointerUp={sus}
        onPointerCancel={sus}
        onClick={(e) => {
          e.stopPropagation();
          if (aTras) {
            aTras = false;
            return;
          }
          props.onClose();
        }}
        style={{
          position: "fixed",
          inset: 0,
          // Peste dialogul de pe telefon (998) și peste popover-ul de profil.
          "z-index": 1000,
          display: "flex",
          "flex-direction": "column",
          "align-items": "center",
          "justify-content": "center",
          padding: "24px",
          "touch-action": "none",
          cursor: "zoom-out",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "#0A0A0B",
            // Plin, ca în aplicație; se stinge doar cât tragi, ca să se vadă profilul la care te întorci.
            // La 300 px trași ajunge la 35%, ca în aplicație.
            opacity: aparut() ? Math.max(0.35, 1 - (tras() / 300) * 0.65) : 0,
            transition: start === undefined ? "opacity 160ms ease-out" : "none",
          }}
        />
        <div
          style={{
            position: "relative",
            display: "flex",
            "flex-direction": "column",
            "align-items": "center",
            opacity: aparut() ? 1 : 0,
            transform: `translateY(${tras()}px) scale(${aparut() ? 1 : 0.94})`,
            transition:
              start === undefined
                ? "opacity 160ms ease-out, transform 160ms ease-out"
                : "none",
          }}
        >
          <img
            src={props.url}
            alt={`Poza lui ${props.nume}`}
            draggable={false}
            // Originalul care nu se încarcă: rămâne pătratul gri, fără iconița de imagine stricată (ca în aplicație).
            onError={(e) => (e.currentTarget.style.visibility = "hidden")}
            style={{
              width: latura,
              height: latura,
              "object-fit": "cover",
              "border-radius": "16px",
              // Cât se încarcă originalul, un pătrat gri, nu o gaură.
              background: "#1C1C1E",
              display: "block",
            }}
          />
          <div
            style={{
              color: "#FFFFFF",
              "margin-top": "16px",
              // Inter Bold, ca titlurile din aplicație (`stilTitlu(20)`: −1,5% spațiere de la 20 în sus).
              "font-size": "20px",
              "font-weight": 700,
              "letter-spacing": "-0.3px",
              "max-width": latura,
              overflow: "hidden",
              "text-overflow": "ellipsis",
              "white-space": "nowrap",
              "text-align": "center",
            }}
          >
            {props.nume}
          </div>
          <Show when={props.username}>
            <div
              style={{
                color: "#98989F",
                "font-size": "14px",
                "margin-top": "2px",
              }}
            >
              @{props.username}
            </div>
          </Show>
        </div>
        <button
          type="button"
          aria-label="Închide poza"
          onClick={(e) => {
            e.stopPropagation();
            props.onClose();
          }}
          style={{
            position: "absolute",
            top: "calc(env(safe-area-inset-top) + 12px)",
            right: "14px",
            width: "36px",
            height: "36px",
            "border-radius": "50%",
            border: "none",
            display: "flex",
            "align-items": "center",
            "justify-content": "center",
            background: "rgba(255,255,255,0.14)",
            color: "#FFFFFF",
            cursor: "pointer",
            opacity: aparut() ? 1 : 0,
            transition: "opacity 160ms ease-out",
          }}
        >
          <Symbol size={20}>close</Symbol>
        </button>
      </div>
    </Portal>
  );
}
