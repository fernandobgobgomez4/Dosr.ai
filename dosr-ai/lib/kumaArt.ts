// Kuma's outfit art (E8, 12-14): one full-body image per outfit, in the hero slots it fits (see ART
// SLOTS in lib/kuma.ts). Kept apart from lib/kuma.ts so that file stays plain data for its node check.
// A Record over every OutfitId: an outfit added without art fails the typecheck.
import type { ArtSlot, OutfitId } from './kuma';

const ART: Record<OutfitId, number> = {
  rookie: require('../assets/mascot/kuma-rookie.webp'),
  field: require('../assets/mascot/kuma-field.webp'),
  coach: require('../assets/mascot/kuma-coach.webp'),
  photo: require('../assets/mascot/kuma-photo.webp'),
  iron: require('../assets/mascot/kuma-iron.webp'),
  podium: require('../assets/mascot/kuma-podium.webp'),
  lab: require('../assets/mascot/kuma-lab.webp'),
  midnight: require('../assets/mascot/kuma-midnight.webp'),
  dojo: require('../assets/mascot/kuma-dojo.webp'),
  astro: require('../assets/mascot/kuma-astro.webp'),
  nightshift: require('../assets/mascot/kuma-nightshift.webp'),
  caped: require('../assets/mascot/kuma-caped.webp'),
};

// The tab-bar peek (E9): head + shoulders cropped to the plain peek's 300 x 285 frame by
// vault WIKI/Dosr-AI/labs/kuma/art/peek_crop.py (re-run it after any art change).
const PEEK: Partial<Record<OutfitId, number>> = {
  rookie: require('../assets/mascot/kuma-rookie-peek.webp'),
  field: require('../assets/mascot/kuma-field-peek.webp'),
  coach: require('../assets/mascot/kuma-coach-peek.webp'),
  photo: require('../assets/mascot/kuma-photo-peek.webp'),
  iron: require('../assets/mascot/kuma-iron-peek.webp'),
  podium: require('../assets/mascot/kuma-podium-peek.webp'),
  lab: require('../assets/mascot/kuma-lab-peek.webp'),
  midnight: require('../assets/mascot/kuma-midnight-peek.webp'),
  dojo: require('../assets/mascot/kuma-dojo-peek.webp'),
  astro: require('../assets/mascot/kuma-astro-peek.webp'),
  nightshift: require('../assets/mascot/kuma-nightshift-peek.webp'),
  caped: require('../assets/mascot/kuma-caped-peek.webp'),
};

/** Leaning out from behind a card on Home: the same drawing, mirrored (his tail on the outside), 333 x 400. */
const LEAN: Record<OutfitId, number> = {
  rookie: require('../assets/mascot/kuma-rookie-lean.webp'),
  field: require('../assets/mascot/kuma-field-lean.webp'),
  coach: require('../assets/mascot/kuma-coach-lean.webp'),
  photo: require('../assets/mascot/kuma-photo-lean.webp'),
  iron: require('../assets/mascot/kuma-iron-lean.webp'),
  podium: require('../assets/mascot/kuma-podium-lean.webp'),
  lab: require('../assets/mascot/kuma-lab-lean.webp'),
  midnight: require('../assets/mascot/kuma-midnight-lean.webp'),
  dojo: require('../assets/mascot/kuma-dojo-lean.webp'),
  astro: require('../assets/mascot/kuma-astro-lean.webp'),
  nightshift: require('../assets/mascot/kuma-nightshift-lean.webp'),
  caped: require('../assets/mascot/kuma-caped-lean.webp'),
};

/** An outfit's art for one hero slot, or null (plain pose) when nothing is worn or the slot has no art:
 *  an outfit with no peek crop keeps the plain peek. */
export function outfitArt(id: OutfitId | null | undefined, slot: ArtSlot): number | null {
  if (!id) return null;
  return (slot === 'peek' ? PEEK[id] : slot === 'lean' ? LEAN[id] : ART[id]) ?? null;
}
