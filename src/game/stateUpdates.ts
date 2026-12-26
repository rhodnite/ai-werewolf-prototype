import type {
  ActiveGameState,
  GamePhase,
  GameState,
  PlayerId,
} from './types.ts'

type ActivePhase = Exclude<GamePhase, 'finished'>

const NEXT_PHASE: Record<ActivePhase, ActivePhase> = {
  night: 'morning',
  morning: 'meeting',
  meeting: 'voting',
  voting: 'night',
}

export function eliminatePlayer(
  state: ActiveGameState,
  playerId: PlayerId,
): ActiveGameState {
  const player = state.players.find(({ id }) => id === playerId)
  if (!player) {
    throw new Error(`Unknown player ID: ${playerId}`)
  }
  if (!player.isAlive) {
    throw new Error(`Player is already eliminated: ${playerId}`)
  }

  return {
    ...state,
    players: state.players.map((candidate) =>
      candidate.id === playerId
        ? { ...candidate, isAlive: false }
        : candidate,
    ),
  }
}

export function transitionGamePhase(
  state: GameState,
  nextPhase: GamePhase,
): ActiveGameState {
  if (state.phase === 'finished') {
    throw new Error('Cannot transition a finished game.')
  }

  const expectedNextPhase = NEXT_PHASE[state.phase]
  if (nextPhase !== expectedNextPhase) {
    throw new Error(
      `Invalid game phase transition: ${state.phase} -> ${nextPhase}.`,
    )
  }

  return {
    ...state,
    phase: expectedNextPhase,
    round: state.round + (state.phase === 'voting' ? 1 : 0),
  }
}
