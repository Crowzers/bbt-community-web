import { BBT_ADMIN_URL } from "../config";

/**
 * BBT: adresa piesei care expiră (8 dec 2026, piesele în bucketul privat), ca pe site (`website/src/lib/adresaPiesa.ts`) și
 * în aplicație. Design: `admin/docs/plans/2026-12-08-piese-bucket-privat-design.md` din BBT Platform.
 *
 * Adminul nu mai dă adrese publice permanente pentru piese: `url` e o adresă semnată care ține cam o oră (`urlExpiraLa`), iar
 * `biletRedare` (30 de zile) cere alta de la `GET /api/public/songs/[id]/redare`. Playerul o reîmprospătează singur, deci omul
 * nu vede nimic, oricât ar ține piesa pe pauză.
 */

export type AdresaRedare = { url: string; urlExpiraLa: string | null };

/**
 * Cu cât înainte de expirare se cere adresa nouă. 20 de minute: o piesă pornită acum trebuie să încapă întreagă pe adresa pe
 * care o are, inclusiv cererile `Range` de la derulare și de la iPhone-ul blocat, care merg tot pe ea.
 */
export const MARGINE_EXPIRARE_MS = 20 * 60_000;

/** Sub atâta până la expirare, adresa e socotită moartă: o piesă pornită pe ea n-ar apuca să încarce. */
export const ADRESA_MOARTA_MS = 60_000;

/** Adresa moare în mai puțin de `margineMs` (sau a murit deja). Fără `urlExpiraLa` (adresă publică veche): niciodată. */
export function expiraCurand(
  p: { urlExpiraLa?: string | null },
  margineMs = MARGINE_EXPIRARE_MS,
  acum = Date.now(),
): boolean {
  if (!p.urlExpiraLa) return false;
  const la = new Date(p.urlExpiraLa).getTime();
  return Number.isFinite(la) && la - acum < margineMs;
}

/**
 * Calea fișierului, fără semnătură. Două adrese cu aceeași cale = același MP3 semnat altfel, deci NU altă piesă: playerul nu
 * o ia de la capăt. O cale nouă = fișierul înlocuit („Modifică piesa”).
 */
export const caleaFisierului = (url: string | undefined) =>
  (url ?? "").split("?")[0];

/** O adresă nouă pentru piesă, sau `null` (fără bilet, bilet expirat, piesă ștearsă, fără rețea). Nu aruncă. */
export async function adresaNoua(
  id: string,
  biletRedare: string | null | undefined,
): Promise<AdresaRedare | null> {
  if (!biletRedare) return null;
  try {
    const r = await fetch(
      `${BBT_ADMIN_URL}/api/public/songs/${encodeURIComponent(id)}/redare?b=${encodeURIComponent(biletRedare)}`,
      { cache: "no-store" },
    );
    if (!r.ok) return null;
    const d = (await r.json()) as { url?: unknown; urlExpiraLa?: unknown };
    return typeof d.url === "string" && d.url
      ? {
          url: d.url,
          urlExpiraLa: typeof d.urlExpiraLa === "string" ? d.urlExpiraLa : null,
        }
      : null;
  } catch {
    return null;
  }
}
