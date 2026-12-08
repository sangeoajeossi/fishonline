// 유저가 고른 목표가 먹이 찾기·숨기에 주는 배율 표. 목표마다 다른 건 수치뿐이다.
import { t } from '../i18n';
import type { Goal } from './types';

export interface GoalEffect {
  label: string;
  /** 먹이를 찾을 확률 배율 */
  eat: number;
  /** 깨어 있을 때 숨는 정도. 1이면 쉬는 것만큼 잘 숨음 */
  hide: number;
}

export const GOALS: Record<Goal, GoalEffect> = {
  free: { label: t('자유롭게', 'Free roam'), eat: 1.0, hide: 0.4 },
  food: { label: t('먹이 찾기', 'Find food'), eat: 1.3, hide: 0.25 },
  hide: { label: t('숨어 지내기', 'Stay hidden'), eat: 0.6, hide: 1.0 },
};

export const GOAL_ORDER: readonly Goal[] = ['free', 'food', 'hide'];
