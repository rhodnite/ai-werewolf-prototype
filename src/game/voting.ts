import { determineGameOutcome } from './morning.ts'
import { eliminatePlayer, transitionGamePhase } from './stateUpdates.ts'
import type {
  ActiveGameState,
  GameState,
  PendingVoteRoundRecord,
  PlayerId,
  RevealedVoteRoundRecord,
  VoteRecord,
  VoteRoundRecord,
  VoteTallyRecord,
} from './types.ts'

function getCurrentVoteRound(
  state: ActiveGameState,
): PendingVoteRoundRecord | undefined {
  const currentRounds = state.voteHistory.filter(
    ({ round }) => round === state.round,
  )
  if (currentRounds.length > 1) {
    throw new Error(`Multiple vote records exist for round ${state.round}.`)
  }

  if (
    state.voteHistory.some(
      (voteRound) =>
        voteRound.round !== state.round && !voteRound.revealed,
    )
  ) {
    throw new Error('An unresolved vote round exists outside the current round.')
  }

  const currentRound = currentRounds[0]
  if (!currentRound) {
    return undefined
  }
  if (currentRound.revealed) {
    throw new Error(`Voting has already been resolved for round ${state.round}.`)
  }

  const voters = new Set<PlayerId>()
  const voteIds = new Set<string>()
  for (const vote of currentRound.votes) {
    const voter = state.players.find(({ id }) => id === vote.voterId)
    const target = state.players.find(({ id }) => id === vote.targetId)
    if (!voter || !voter.isAlive) {
      throw new Error(`Invalid voter in pending votes: ${vote.voterId}`)
    }
    if (!target || !target.isAlive || target.id === voter.id) {
      throw new Error(`Invalid target in pending votes: ${vote.targetId}`)
    }
    if (voters.has(voter.id)) {
      throw new Error(`Duplicate voter in pending votes: ${voter.id}`)
    }
    if (voteIds.has(vote.id)) {
      throw new Error(`Duplicate vote ID in pending votes: ${vote.id}`)
    }
    voters.add(voter.id)
    voteIds.add(vote.id)
  }

  return currentRound
}

function replaceVoteRound(
  state: ActiveGameState,
  voteRound: VoteRoundRecord,
): ActiveGameState {
  const existingIndex = state.voteHistory.findIndex(
    ({ round }) => round === voteRound.round,
  )
  const voteHistory =
    existingIndex === -1
      ? [...state.voteHistory, voteRound]
      : state.voteHistory.map((existing, index) =>
          index === existingIndex ? voteRound : existing,
        )

  return { ...state, voteHistory }
}

function resolveVoteRound(
  state: ActiveGameState,
  votes: readonly VoteRecord[],
): GameState {
  const livingPlayers = state.players.filter((player) => player.isAlive)
  const tally: VoteTallyRecord[] = livingPlayers.map((player) => ({
    targetId: player.id,
    voteCount: votes.filter((vote) => vote.targetId === player.id).length,
  }))
  const highestVoteCount = Math.max(...tally.map(({ voteCount }) => voteCount))
  const leaders = tally.filter(
    ({ voteCount }) => voteCount === highestVoteCount,
  )
  const eliminatedPlayerId =
    leaders.length === 1 ? leaders[0].targetId : null
  const revealedRound: RevealedVoteRoundRecord = {
    round: state.round,
    votes,
    revealed: true,
    tally,
    eliminatedPlayerId,
  }

  const completedVotingState = replaceVoteRound(state, revealedRound)
  let resolvedState = completedVotingState
  if (eliminatedPlayerId) {
    resolvedState = eliminatePlayer(resolvedState, eliminatedPlayerId)
  }

  const outcome = determineGameOutcome(resolvedState)
  if (outcome) {
    return {
      ...resolvedState,
      phase: 'finished',
      outcome,
    }
  }

  const nextNightState = transitionGamePhase(completedVotingState, 'night')
  return { ...nextNightState, players: resolvedState.players }
}

export function submitVote(
  state: GameState,
  voterId: PlayerId,
  targetId: PlayerId,
): GameState {
  if (state.phase !== 'voting') {
    throw new Error('Votes can only be submitted during the voting phase.')
  }

  const livingPlayers = state.players.filter((player) => player.isAlive)
  if (livingPlayers.length < 2) {
    throw new Error('Voting requires at least two living players.')
  }

  const voter = state.players.find(({ id }) => id === voterId)
  if (!voter) {
    throw new Error(`Unknown voter ID: ${voterId}`)
  }
  if (!voter.isAlive) {
    throw new Error(`Eliminated player cannot vote: ${voterId}`)
  }

  const target = state.players.find(({ id }) => id === targetId)
  if (!target) {
    throw new Error(`Unknown vote target ID: ${targetId}`)
  }
  if (!target.isAlive) {
    throw new Error(`Cannot vote for an eliminated player: ${targetId}`)
  }
  if (target.id === voter.id) {
    throw new Error('A player cannot vote for themselves.')
  }

  const currentRound = getCurrentVoteRound(state)
  const previousVotes = currentRound?.votes ?? []
  if (
    previousVotes.some(
      ({ voterId: previousVoterId }) => previousVoterId === voterId,
    )
  ) {
    throw new Error(`Player has already voted this round: ${voterId}`)
  }

  const voteId = `${state.gameId}-round-${state.round}-vote-${
    previousVotes.length + 1
  }`
  if (
    state.voteHistory.some((voteRound) =>
      voteRound.votes.some((vote) => vote.id === voteId),
    )
  ) {
    throw new Error(`Vote ID already exists: ${voteId}`)
  }

  const votes: readonly VoteRecord[] = [
    ...previousVotes,
    { id: voteId, voterId, targetId },
  ]
  const voters = new Set(votes.map(({ voterId: id }) => id))
  if (voters.size < livingPlayers.length) {
    const pendingRound: PendingVoteRoundRecord = {
      round: state.round,
      votes,
      revealed: false,
    }
    return replaceVoteRound(state, pendingRound)
  }

  if (
    voters.size !== livingPlayers.length ||
    livingPlayers.some((player) => !voters.has(player.id))
  ) {
    throw new Error('Vote submissions do not match the living players.')
  }

  return resolveVoteRound(state, votes)
}
