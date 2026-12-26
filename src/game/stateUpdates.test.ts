import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInitialGame } from './initializeGame.ts'
import { determineMeetingOrder, recordMeetingSpeech } from './meeting.ts'
import { eliminatePlayer, transitionGamePhase } from './stateUpdates.ts'
import type { FinishedGameState } from './types.ts'

function createTestGame() {
  return createInitialGame({
    random: () => 0.5,
    createGameId: () => 'state-update-test',
  })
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
    const voting = transitionGamePhase(completedMeeting, 'voting')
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
