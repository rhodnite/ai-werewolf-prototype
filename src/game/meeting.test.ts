import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInitialGame } from './initializeGame.ts'
import {
  advanceMeetingToVoting,
  determineMeetingOrder,
  getCurrentMeetingTurn,
  hasSpokenInMeeting,
  recordMeetingSpeech,
} from './meeting.ts'
import { getPlayerView } from './playerView.ts'
import { transitionGamePhase } from './stateUpdates.ts'
import type { ActiveGameState, PlayerId } from './types.ts'

function createTestGame() {
  return createInitialGame({
    random: () => 0.5,
    createGameId: () => 'meeting-test',
  })
}

function enterMeeting(
  state: ActiveGameState = createTestGame(),
  livingIds: readonly PlayerId[] = state.players.map(({ id }) => id),
) {
  const living = new Set(livingIds)
  const players = state.players.map((player) => ({
    ...player,
    isAlive: living.has(player.id),
  }))
  const beforeMorning = transitionGamePhase(
    { ...state, players },
    'morning',
  )

  return transitionGamePhase(beforeMorning, 'meeting')
}

describe('determineMeetingOrder', () => {
  it('orders every living player once and excludes eliminated players', () => {
    const state = createTestGame()
    const livingIds = [
      state.players[0].id,
      state.players[2].id,
      state.players[4].id,
    ]
    const meeting = enterMeeting(state, livingIds)
    const ordered = determineMeetingOrder(meeting, () => 0)
    const speakerIds = ordered.meetingOrderHistory[0].speakerIds

    assert.equal(speakerIds.length, livingIds.length)
    assert.equal(new Set(speakerIds).size, speakerIds.length)
    assert.deepEqual(new Set(speakerIds), new Set(livingIds))
    assert.ok(
      speakerIds.every((id) =>
        meeting.players.find((player) => player.id === id)?.isAlive,
      ),
    )
    assert.deepEqual(meeting.meetingOrderHistory, [])
  })

  it('reproduces an order with a fixed random source and never rerolls it', () => {
    const meeting = enterMeeting()
    const first = determineMeetingOrder(meeting, () => 0.37)
    const repeated = determineMeetingOrder(first, () => {
      throw new Error('Random source must not be used after order selection.')
    })
    const reproduced = determineMeetingOrder(
      enterMeeting(),
      () => 0.37,
    )

    assert.strictEqual(repeated, first)
    assert.deepEqual(
      first.meetingOrderHistory[0].speakerIds,
      reproduced.meetingOrderHistory[0].speakerIds,
    )
  })

  it('rejects invalid random values and a meeting with no living players', () => {
    const meeting = enterMeeting()
    for (const value of [-0.1, 1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () => determineMeetingOrder(meeting, () => value),
        RangeError,
      )
    }

    const noLivingPlayers = enterMeeting(createTestGame(), [])
    assert.throws(
      () => determineMeetingOrder(noLivingPlayers),
      /no living players/,
    )
    assert.deepEqual(meeting.meetingOrderHistory, [])
  })

  it('rejects setting an order outside a meeting or with duplicate living IDs', () => {
    const state = createTestGame()
    assert.throws(
      () => determineMeetingOrder(state),
      /only be set during the meeting phase/,
    )

    const orderedMeeting = enterMeeting(state)
    const duplicatePlayer = { ...orderedMeeting.players[0] }
    const duplicateIds = {
      ...orderedMeeting,
      players: [...orderedMeeting.players, duplicatePlayer],
    }
    assert.throws(
      () => determineMeetingOrder(duplicateIds),
      /duplicate player IDs/,
    )
  })
})

describe('meeting speech progression', () => {
  it('waits for human input when the human player is next', () => {
    const meeting = determineMeetingOrder(enterMeeting(), () => 0.999999)
    const turn = getCurrentMeetingTurn(meeting)

    assert.deepEqual(turn, {
      status: 'waiting-for-human-input',
      round: meeting.round,
      speakerId: 'human-player',
      speakerIndex: 0,
    })
    assert.deepEqual(meeting.speechHistory, [])
  })

  it('records speech in order and advances to voting only after everyone speaks', () => {
    const initial = determineMeetingOrder(enterMeeting(), () => 0.999999)
    const speakerIds = initial.meetingOrderHistory[0].speakerIds
    let state = initial

    assert.throws(
      () => advanceMeetingToVoting(state),
      /before every living player has spoken/,
    )
    assert.throws(
      () => transitionGamePhase(state, 'voting'),
      /before every living player has spoken/,
    )

    for (const [index, speakerId] of speakerIds.entries()) {
      const turn = getCurrentMeetingTurn(state)
      assert.notEqual(turn.status, 'complete')
      if (turn.status !== 'complete') {
        assert.equal(turn.speakerId, speakerId)
      }
      assert.equal(hasSpokenInMeeting(state, speakerId), false)
      state = recordMeetingSpeech(state, speakerId, `speech ${index + 1}`)
      assert.equal(hasSpokenInMeeting(state, speakerId), true)
      assert.deepEqual(
        state.meetingOrderHistory[0].speakerIds,
        speakerIds,
      )
    }

    assert.deepEqual(getCurrentMeetingTurn(state), {
      status: 'complete',
      round: state.round,
    })
    assert.equal(state.speechHistory.length, speakerIds.length)
    assert.deepEqual(
      state.speechHistory.map(({ speakerId, text }) => [speakerId, text]),
      speakerIds.map((speakerId, index) => [speakerId, `speech ${index + 1}`]),
    )
    assert.equal(advanceMeetingToVoting(state).phase, 'voting')
    assert.equal(state.phase, 'meeting')
    assert.deepEqual(initial.speechHistory, [])
  })

  it('represents an AI turn as pending without generating or recording speech', () => {
    const meeting = determineMeetingOrder(enterMeeting(), () => 0.999999)
    const afterHumanSpeech = recordMeetingSpeech(
      meeting,
      'human-player',
      'human speech',
    )
    const turn = getCurrentMeetingTurn(afterHumanSpeech)

    assert.deepEqual(turn, {
      status: 'awaiting-ai-speech',
      round: meeting.round,
      speakerId: 'ai-player-1',
      speakerIndex: 1,
    })
    assert.equal(afterHumanSpeech.speechHistory.length, 1)
  })

  it('rejects out-of-order and duplicate speeches', () => {
    const meeting = determineMeetingOrder(enterMeeting(), () => 0.999999)
    const secondSpeaker = meeting.meetingOrderHistory[0].speakerIds[1]

    assert.throws(
      () => recordMeetingSpeech(meeting, secondSpeaker, 'early'),
      /out of order/,
    )
    const afterFirst = recordMeetingSpeech(
      meeting,
      'human-player',
      'first speech',
    )
    assert.throws(
      () => recordMeetingSpeech(afterFirst, 'human-player', 'duplicate'),
      /already spoken/,
    )
    assert.deepEqual(meeting.speechHistory, [])
  })

  it('rejects speeches in other phases, from eliminated players, or unknown players', () => {
    const state = createTestGame()
    assert.throws(
      () => recordMeetingSpeech(state, 'human-player', 'text'),
      /only be recorded during the meeting phase/,
    )

    const meeting = enterMeeting(state, ['ai-player-1'])
    const ordered = determineMeetingOrder(meeting, () => 0)
    assert.throws(
      () => recordMeetingSpeech(ordered, 'human-player', 'text'),
      /Eliminated player cannot speak/,
    )
    assert.throws(
      () => recordMeetingSpeech(ordered, 'missing-player', 'text'),
      /Unknown player ID/,
    )
    assert.throws(
      () => hasSpokenInMeeting(ordered, 'missing-player'),
      /Unknown player ID/,
    )
  })

  it('makes meeting order and speech history public without exposing private data', () => {
    const meeting = determineMeetingOrder(enterMeeting(), () => 0.999999)
    const spoken = recordMeetingSpeech(
      meeting,
      'human-player',
      'public speech',
    )
    const humanView = getPlayerView(spoken, 'human-player')
    const otherView = getPlayerView(spoken, 'ai-player-1')

    assert.deepEqual(humanView.meetingOrderHistory, spoken.meetingOrderHistory)
    assert.deepEqual(otherView.meetingOrderHistory, spoken.meetingOrderHistory)
    assert.deepEqual(humanView.speechHistory, spoken.speechHistory)
    assert.deepEqual(otherView.speechHistory, spoken.speechHistory)
    assert.ok(humanView.players.every((player) => !('role' in player)))
    assert.ok(otherView.players.every((player) => !('role' in player)))
    assert.ok(!('nightActionHistory' in humanView))
    assert.ok(!('nightActionHistory' in otherView))
  })

  it('rejects malformed or missing meeting orders and inconsistent speech histories', () => {
    const meeting = enterMeeting()
    assert.throws(
      () => getCurrentMeetingTurn(meeting),
      /Meeting order is not set/,
    )

    const ordered = determineMeetingOrder(meeting, () => 0)
    const duplicateOrder = {
      ...ordered,
      meetingOrderHistory: [
        ...ordered.meetingOrderHistory,
        ordered.meetingOrderHistory[0],
      ],
    }
    assert.throws(
      () => getCurrentMeetingTurn(duplicateOrder),
      /Multiple meeting orders/,
    )

    const inconsistentSpeech = {
      ...ordered,
      speechHistory: [
        {
          id: 'wrong-speaker',
          round: ordered.round,
          speakerId: ordered.meetingOrderHistory[0].speakerIds[1],
          text: 'wrong order',
        },
      ],
    }
    assert.throws(
      () => getCurrentMeetingTurn(inconsistentSpeech),
      /Speech history is inconsistent/,
    )
  })
})
