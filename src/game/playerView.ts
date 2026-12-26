import type {
  GameState,
  PlayerId,
  PlayerView,
  PublicPlayer,
  PublicVoteRound,
  SeerActionRecord,
} from './types.ts'

export function getPlayerView(
  state: GameState,
  viewerId: PlayerId,
): PlayerView {
  const myPlayer = state.players.find((player) => player.id === viewerId)
  if (!myPlayer) {
    throw new Error(`Unknown player ID: ${viewerId}`)
  }

  const players: PublicPlayer[] = state.players.map(
    ({ id, displayName, kind, isAlive }) => ({
      id,
      displayName,
      kind,
      isAlive,
    }),
  )

  const voteHistory: PublicVoteRound[] = state.voteHistory
    .filter((round) => round.revealed)
    .map(({ round, votes }) => ({ round, votes }))

  const sharedView = {
    gameId: state.gameId,
    phase: state.phase,
    round: state.round,
    players,
    myPlayer,
    speechHistory: state.speechHistory,
    voteHistory,
    personalSeerResults: state.nightActionHistory
      .filter(
        (action): action is SeerActionRecord =>
          action.kind === 'seer' && action.actorId === viewerId,
      )
      .map(({ round, targetId, result }) => ({ round, targetId, result })),
  }

  if (state.phase === 'finished') {
    return {
      ...sharedView,
      status: 'finished',
      phase: 'finished',
      outcome: state.outcome,
      finalReveal: {
        players: state.players,
        nightActionHistory: state.nightActionHistory,
        voteHistory: state.voteHistory,
      },
    }
  }

  return {
    ...sharedView,
    status: 'in-progress',
    phase: state.phase,
    outcome: null,
  }
}
