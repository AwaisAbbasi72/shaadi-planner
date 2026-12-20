import Guide, { type GuideName, type GuideProps, type Pose } from './Guide'

/** The old four companion states, still accepted everywhere. Any guide pose works too. */
export type LegacyState = 'idle' | 'celebrating' | 'thinking' | 'reassuring'
export type CompanionState = LegacyState | Pose

const LEGACY: Record<LegacyState, Pose> = {
  idle: 'wave',
  celebrating: 'celebrate',
  thinking: 'thinking',
  reassuring: 'reassuring',
}

export function toPose(state: CompanionState): Pose {
  return (LEGACY as Record<string, Pose>)[state] ?? (state as Pose)
}

type Props = Omit<GuideProps, 'pose' | 'who'> & { state: CompanionState; who?: GuideName | 'auto' }

/** Thin wrapper kept so existing screens don't break: maps the old states onto `<Guide>`. */
export default function ShaadiCompanion({ state, who = 'auto', ...rest }: Props) {
  return <Guide pose={toPose(state)} who={who} {...rest} />
}
