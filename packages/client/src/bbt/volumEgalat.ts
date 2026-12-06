/**
 * BBT: volumul egalat al pieselor (6 dec 2026), ca pe site (`website/src/components/player/PlayerProvider.tsx`, `volumAuzit`).
 * Piesele sunt masterizate la volume diferite, așa că adminul măsoară fiecare MP3 (LUFS) și trimite cu fiecare piesă
 * `corectieVolum`, un factor 0,2-1 calculat în `admin/lib/reguli/volumPiesa.ts`. Playerul înmulțește volumul ales de om cu
 * factorul ăsta înainte să-l dea la `<audio>`; bara de volum a omului rămâne exact unde a pus-o el, corecția nu se vede.
 *
 * ⚠️ Doar `audio.volume`, niciodată Web Audio (`AudioContext`, `GainNode`, `createMediaElementSource`): MP3-urile stau pe
 * R2 fără CORS, iar o sursă `createMediaElementSource` pe un fișier fără CORS iese MUTĂ. De aici și „doar în jos”: `volume`
 * nu trece de 1. Piesele prea încete urcă altfel: adminul le face o copie ridicată (până la -1 dBTP) și o trimite direct
 * ca `url`, deci aici nu e nimic de ridicat. Orice listă nouă de piese ia `url` din API, nu adresa fișierului original.
 * ⚠️ Pe iPhone (Safari) `audio.volume` e doar de citit: acolo corecția nu se aplică și piesele se aud ca înainte. Acceptat.
 */

/**
 * Volumul care ajunge la `<audio>`: volumul omului × factorul piesei. Factor lipsă (admin vechi, piesă nemăsurată) = 1.
 *
 * ⚠️ Rezultatul e strâns în 0-1: `audio.volume` în afara intervalului aruncă `IndexSizeError`, iar un factor stricat de la
 * server n-are voie să oprească redarea.
 */
export function volumAuzit(
  volumOm: number,
  corectieVolum: number | null | undefined,
): number {
  const factor =
    typeof corectieVolum === "number" &&
    Number.isFinite(corectieVolum) &&
    corectieVolum > 0
      ? Math.min(1, corectieVolum)
      : 1;
  const v = (Number.isFinite(volumOm) ? volumOm : 1) * factor;
  return Math.min(1, Math.max(0, v));
}
