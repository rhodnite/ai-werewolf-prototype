import type {
  GameState,
  PlayerId,
  PlayerView,
  PublicPlayer,
  PublicVoteRound,
  RevealedVoteRoundRecord,
} from './types.ts'
import { getPersonalSeerResults } from './nightActions.ts'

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
    .filter(
      (round): round is RevealedVoteRoundRecord => round.revealed,
    )
    .map(({ round, votes, tally, eliminatedPlayerId }) => ({
      round,
      votes,
      tally,
      eliminatedPlayerId,
    }))

  const sharedView = {
    gameId: state.gameId,
    phase: state.phase,
    round: state.round,
    players,
    meetingOrderHistory: state.meetingOrderHistory,
    myPlayer,
    speechHistory: state.speechHistory,
    voteHistory,
    personalSeerResults: getPersonalSeerResults(state, viewerId),
    deathAnnouncements: state.deathAnnouncements,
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
