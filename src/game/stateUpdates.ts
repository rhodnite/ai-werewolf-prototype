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

function hasCompleteMeeting(state: ActiveGameState): boolean {
  const orders = state.meetingOrderHistory.filter(
    ({ round }) => round === state.round,
  )
  if (orders.length !== 1) {
    return false
  }

  const speakerIds = orders[0].speakerIds
  const livingIds = state.players
    .filter((player) => player.isAlive)
    .map((player) => player.id)
  if (
    livingIds.length === 0 ||
    speakerIds.length !== livingIds.length ||
    new Set(speakerIds).size !== speakerIds.length ||
    livingIds.some((id) => !speakerIds.includes(id))
  ) {
    return false
  }

  const speeches = state.speechHistory.filter(
    ({ round }) => round === state.round,
  )
  return (
    speeches.length === speakerIds.length &&
    speeches.every(
      ({ speakerId }, index) => speakerIds[index] === speakerId,
    )
  )
}

function hasCompleteVoting(state: ActiveGameState): boolean {
  const voteRounds = state.voteHistory.filter(
    ({ round }) => round === state.round,
  )
  if (voteRounds.length !== 1 || !voteRounds[0].revealed) {
    return false
  }

  const livingIds = state.players
    .filter((player) => player.isAlive)
    .map((player) => player.id)
  const voterIds = voteRounds[0].votes.map(({ voterId }) => voterId)
  const uniqueVoterIds = new Set(voterIds)

  return (
    livingIds.length > 0 &&
    voterIds.length === livingIds.length &&
    uniqueVoterIds.size === voterIds.length &&
    livingIds.every((id) => uniqueVoterIds.has(id))
  )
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
  if (
    state.phase === 'meeting' &&
    nextPhase === 'voting' &&
    !hasCompleteMeeting(state)
  ) {
    throw new Error('Cannot begin voting before every living player has spoken.')
  }
  if (
    state.phase === 'voting' &&
    nextPhase === 'night' &&
    !hasCompleteVoting(state)
  ) {
    throw new Error(
      'Cannot begin the next night before every living player has completed voting.',
    )
  }

  return {
    ...state,
    phase: expectedNextPhase,
    round: state.round + (state.phase === 'voting' ? 1 : 0),
  }
}
