import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInitialGame } from './initializeGame.ts'
import { determineMeetingOrder, recordMeetingSpeech } from './meeting.ts'
import { eliminatePlayer, transitionGamePhase } from './stateUpdates.ts'
import type {
  ActiveGameState,
  FinishedGameState,
  VoteRecord,
} from './types.ts'

function createTestGame() {
  return createInitialGame({
    random: () => 0.5,
    createGameId: () => 'state-update-test',
  })
}

function completeVoteRecords(state: ActiveGameState): readonly VoteRecord[] {
  const livingPlayers = state.players.filter((player) => player.isAlive)
  return livingPlayers.map((player, index) => ({
    id: `test-vote-${index}`,
    voterId: player.id,
    targetId: livingPlayers[(index + 1) % livingPlayers.length].id,
  }))
}

function createVotingState(): ActiveGameState {
  const morning = transitionGamePhase(createTestGame(), 'morning')
  const meeting = transitionGamePhase(morning, 'meeting')
  const orderedMeeting = determineMeetingOrder(meeting, () => 0)
  const completedMeeting = orderedMeeting.meetingOrderHistory[0].speakerIds.reduce(
    (state, speakerId) => recordMeetingSpeech(state, speakerId, 'test speech'),
    orderedMeeting,
  )

  return transitionGamePhase(completedMeeting, 'voting')
}

describe('eliminatePlayer', () => {
  it('marks a living player eliminated without mutating the original state', () => {
    const state = createTestGame()
    const targetId = state.players[0].id
    const updatedState = eliminatePlayer(state, targetId)

    assert.notStrictEqual(updatedState, state)
    assert.notStrictEqual(updatedState.players, state.players)
    assert.equal(
      updatedState.players.find(({ id }) => id === targetId)?.isAlive,
      false,
    )
    assert.equal(
      state.players.find(({ id }) => id === targetId)?.isAlive,
      true,
    )
    assert.equal(updatedState.round, state.round)
    assert.equal(updatedState.phase, state.phase)
  })

  it('rejects an unknown player ID', () => {
    const state = createTestGame()

    assert.throws(
      () => eliminatePlayer(state, 'unknown-player'),
      /Unknown player ID/,
    )
  })

  it('rejects eliminating a player who is already eliminated', () => {
    const state = createTestGame()
    const targetId = state.players[0].id
    const onceEliminated = eliminatePlayer(state, targetId)

    assert.throws(
      () => eliminatePlayer(onceEliminated, targetId),
      /already eliminated/,
    )
  })
})

describe('transitionGamePhase', () => {
  it('allows only the specified phase sequence and increments the round after voting', () => {
    const initialState = createTestGame()
    const morning = transitionGamePhase(initialState, 'morning')
    const meeting = transitionGamePhase(morning, 'meeting')
    const orderedMeeting = determineMeetingOrder(meeting, () => 0)
    const completedMeeting = orderedMeeting.meetingOrderHistory[0].speakerIds.reduce(
      (state, speakerId) => recordMeetingSpeech(state, speakerId, 'test speech'),
      orderedMeeting,
    )
    const votingWithoutVotes = transitionGamePhase(completedMeeting, 'voting')
    const voting: ActiveGameState = {
      ...votingWithoutVotes,
      voteHistory: [
        {
          round: votingWithoutVotes.round,
          votes: completeVoteRecords(votingWithoutVotes),
          revealed: true,
          tally: [],
          eliminatedPlayerId: null,
        },
      ],
    }
    const nextNight = transitionGamePhase(voting, 'night')

    assert.deepEqual(
      [morning.phase, meeting.phase, voting.phase, nextNight.phase],
      ['morning', 'meeting', 'voting', 'night'],
    )
    assert.deepEqual(
      [morning.round, meeting.round, voting.round, nextNight.round],
      [1, 1, 1, 2],
    )
    assert.equal(initialState.phase, 'night')
    assert.equal(initialState.round, 1)
  })

  it('rejects voting-to-night when the current round has no vote record', () => {
    const voting = createVotingState()

    assert.throws(
      () => transitionGamePhase(voting, 'night'),
      /before every living player has completed voting/,
    )
  })

  it('rejects voting-to-night while the current round vote is unrevealed', () => {
    const voting = createVotingState()
    const pendingVoting: ActiveGameState = {
      ...voting,
      voteHistory: [
        {
          round: voting.round,
          votes: completeVoteRecords(voting).slice(0, 1),
          revealed: false,
        },
      ],
    }

    assert.throws(
      () => transitionGamePhase(pendingVoting, 'night'),
      /before every living player has completed voting/,
    )
  })

  it('rejects a revealed vote record with missing voters', () => {
    const voting = createVotingState()
    const incompleteVoting: ActiveGameState = {
      ...voting,
      voteHistory: [
        {
          round: voting.round,
          votes: completeVoteRecords(voting).slice(0, -1),
          revealed: true,
          tally: [],
          eliminatedPlayerId: null,
        },
      ],
    }

    assert.throws(
      () => transitionGamePhase(incompleteVoting, 'night'),
      /before every living player has completed voting/,
    )
  })

  it('rejects a revealed vote record with duplicate voters', () => {
    const voting = createVotingState()
    const completeVotes = completeVoteRecords(voting)
    const duplicatedVotes = [
      ...completeVotes.slice(0, -1),
      {
        ...completeVotes[0],
        id: 'test-vote-duplicate',
      },
    ]
    const inconsistentVoting: ActiveGameState = {
      ...voting,
      voteHistory: [
        {
          round: voting.round,
          votes: duplicatedVotes,
          revealed: true,
          tally: [],
          eliminatedPlayerId: null,
        },
      ],
    }

    assert.throws(
      () => transitionGamePhase(inconsistentVoting, 'night'),
      /before every living player has completed voting/,
    )
  })

  it('allows voting-to-night with one confirmed vote from every living player', () => {
    const votingWithoutVotes = createVotingState()
    const voting: ActiveGameState = {
      ...votingWithoutVotes,
      voteHistory: [
        {
          round: votingWithoutVotes.round,
          votes: completeVoteRecords(votingWithoutVotes),
          revealed: true,
          tally: [],
          eliminatedPlayerId: null,
        },
      ],
    }

    const nextNight = transitionGamePhase(voting, 'night')

    assert.equal(nextNight.phase, 'night')
    assert.equal(nextNight.round, voting.round + 1)
    assert.equal(voting.phase, 'voting')
    assert.equal(voting.round, 1)
  })

  it('rejects an out-of-order phase without mutating the original state', () => {
    const state = createTestGame()

    assert.throws(
      () => transitionGamePhase(state, 'meeting'),
      /Invalid game phase transition: night -> meeting/,
    )
    assert.throws(
      () => transitionGamePhase(state, 'finished'),
      /Invalid game phase transition: night -> finished/,
    )
    assert.equal(state.phase, 'night')
    assert.equal(state.round, 1)
  })

  it('rejects transitions from a finished game', () => {
    const state = createTestGame()
    const finishedState: FinishedGameState = {
      ...state,
      phase: 'finished',
      outcome: {
        winner: 'villagers',
        reason: 'werewolves-eliminated',
      },
    }

    assert.throws(
      () => transitionGamePhase(finishedState, 'night'),
      /Cannot transition a finished game/,
    )
    assert.equal(finishedState.phase, 'finished')
    assert.equal(finishedState.round, 1)
  })
})
