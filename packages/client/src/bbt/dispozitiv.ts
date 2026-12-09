/**
 * BBT: identificatorul acestei instalări a hub-ului, pentru „Dispozitivele tale” (9 dec 2026). Design în platformă:
 * `admin/docs/plans/2026-12-09-dispozitivele-tale-design.md`, D3.
 *
 * Pleacă în corpul logării (`auth/login`) și al schimbului de cod (`stoat/schimb`). Adminul grupează după el sesiunile
 * aceleiași instalări într-un singur rând și trimite emailul de „dispozitiv nou” doar la un identificator pe care nu
 * l-a mai văzut.
 *
 * ⚠️ NU se șterge la ieșirea din cont. Altfel fiecare logare de pe același calculator ar fi „dispozitiv nou”, cu email
 * de fiecare dată. Nu e un secret: spune doar „e același browser ca data trecută”, nu deschide nimic.
 *
 * ⚠️ Aceeași cheie și același format le citește și scriptul inline din `index.html` (schimbul pornit înaintea
 * bundle-ului). Schimbi aici, schimbi și acolo.
 */

export const CHEIE_DISPOZITIV = "bbt_dispozitiv";

/** Ce acceptă adminul (`dispozitivIdValid`); orice altceva e ignorat acolo, deci îl refacem aici. */
const FORMAT = /^[A-Za-z0-9_-]{16,100}$/;

/** Rezerva pentru browserele fără `localStorage` (navigare privată veche): cel puțin aceeași valoare cât trăiește pagina. */
let inMemorie: string | null = null;

function nou(): string {
  const octeti = new Uint8Array(24);
  crypto.getRandomValues(octeti);
  return Array.from(octeti, (o) => o.toString(16).padStart(2, "0")).join("");
}

export function dispozitivId(): string {
  try {
    const salvat = localStorage.getItem(CHEIE_DISPOZITIV);
    if (salvat && FORMAT.test(salvat)) return salvat;
    const id = nou();
    localStorage.setItem(CHEIE_DISPOZITIV, id);
    return id;
  } catch {
    inMemorie ??= nou();
    return inMemorie;
  }
}
