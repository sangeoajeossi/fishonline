// 앨범: 사건 사진을 골라 담고 빼고, 담은 사진을 아쿠아리움 액자에 걸고 내리는 일을 맡는다.
import type { LogEvent, VariantId, World } from '../sim/types';
import { ALBUM_BASE, ALBUM_PASS, FRAME_MAX } from './config';
import type { PhotoEntry, PlayerMeta } from './save';
import { hasPass } from './shop';

export type PinResult = 'ok' | 'full' | 'duplicate';
export type FrameResult = 'hung' | 'removed' | 'full';

/** 지금 담을 수 있는 칸 수(월 패스가 있으면 늘어남) */
export function albumCapacity(meta: PlayerMeta, now: number): number {
  return hasPass(meta, now) ? ALBUM_PASS : ALBUM_BASE;
}

function sameEvent(a: LogEvent, b: LogEvent): boolean {
  return a.tick === b.tick && a.type === b.type && a.fishId === b.fishId && a.other?.id === b.other?.id;
}

export function isPinned(meta: PlayerMeta, event: LogEvent): boolean {
  return meta.album.some((p) => sameEvent(p.event, event));
}

/** 사건의 주인공 이름·종·색 변이. 바다에 없으면 아쿠아리움·일생 카드에서 찾는다 */
function subjectOf(world: World, fishId: number): { name: string; speciesId: string; variant: VariantId } | undefined {
  return world.fish.find((f) => f.id === fishId) ?? world.aquarium.find((a) => a.id === fishId) ?? world.lifeCards.find((c) => c.fishId === fishId);
}

/** 사건 사진을 앨범에 담는다. 물고기가 사라져도 남게 이름·종을 같이 복사해 둔다 */
export function pinPhoto(meta: PlayerMeta, world: World, event: LogEvent, now: number): PinResult {
  if (isPinned(meta, event)) return 'duplicate';
  if (meta.album.length >= albumCapacity(meta, now)) return 'full';
  const subject = subjectOf(world, event.fishId);
  if (!subject) return 'full';
  meta.album.push({ event: { ...event }, name: subject.name, speciesId: subject.speciesId, variant: subject.variant });
  return 'ok';
}

/** 앨범에서 뺀다. 액자에 걸려 있었으면 같이 내린다 */
export function unpinPhoto(meta: PlayerMeta, index: number): void {
  const [removed] = meta.album.splice(index, 1);
  if (removed) meta.frames = meta.frames.filter((f) => !sameEvent(f.event, removed.event));
}

export function isFramed(meta: PlayerMeta, event: LogEvent): boolean {
  return meta.frames.some((f) => sameEvent(f.event, event));
}

/** 앨범 사진을 내 아쿠아리움 액자에 건다. 이미 걸려 있으면 내린다. 액자가 다 찼으면 'full' */
export function toggleFrame(meta: PlayerMeta, entry: PhotoEntry): FrameResult {
  if (isFramed(meta, entry.event)) {
    meta.frames = meta.frames.filter((f) => !sameEvent(f.event, entry.event));
    return 'removed';
  }
  if (meta.frames.length >= FRAME_MAX) return 'full';
  meta.frames.push({ ...entry, event: { ...entry.event } });
  return 'hung';
}
