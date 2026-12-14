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

/** An outfit's art for one hero slot, or null (plain pose) when nothing is worn or the slot has no art.
 *  The peek has none yet: a full-body image doesn't fit its 300 x 285 frame. */
export function outfitArt(id: OutfitId | null | undefined, slot: ArtSlot): number | null {
  if (!id || slot === 'peek') return null;
  return ART[id] ?? null;
}
