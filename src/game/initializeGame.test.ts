import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInitialGame } from './initializeGame.ts'
import { getPlayerView } from './playerView.ts'
import type {
  ActiveGameState,
  FinishedGameState,
  GameState,
} from './types.ts'

function sequenceRandom(values: readonly number[]): () => number {
  let index = 0
  return () => values[index++] ?? Number.NaN
}

function createTestGame(random: () => number = () => 0.5) {
  return createInitialGame({
    random,
    createGameId: () => 'test-game',
  })
}

describe('createInitialGame', () => {
  it('creates one human, four AI, and the specified role composition', () => {
    const state = createTestGame()

    assert.equal(state.players.length, 5)
    assert.equal(state.players.filter(({ kind }) => kind === 'human').length, 1)
    assert.equal(state.players.filter(({ kind }) => kind === 'ai').length, 4)
    assert.equal(
      state.players.filter(({ role }) => role === 'villager').length,
      3,
    )
    assert.equal(
      state.players.filter(({ role }) => role === 'werewolf').length,
      1,
    )
    assert.equal(state.players.filter(({ role }) => role === 'seer').length, 1)
  })

  it('creates unique player IDs and the expected initial state', () => {
    const state = createTestGame()
    const playerIds = state.players.map(({ id }) => id)

    assert.equal(new Set(playerIds).size, playerIds.length)
    assert.equal(state.gameId, 'test-game')
    assert.equal(state.phase, 'night')
    assert.equal(state.round, 1)
    assert.ok(state.players.every(({ isAlive }) => isAlive))
    assert.deepEqual(state.meetingOrderHistory, [])
    assert.deepEqual(state.speechHistory, [])
    assert.deepEqual(state.voteHistory, [])
    assert.deepEqual(state.nightActionHistory, [])
    assert.deepEqual(state.deathAnnouncements, [])
    assert.equal(state.outcome, null)
  })

  it('uses the injected random source to shuffle roles', () => {
    const villagerFirst = createTestGame(sequenceRandom([0, 0, 0, 0]))
    const seerFirst = createTestGame(sequenceRandom([0, 0.99, 0.99, 0.99]))

    assert.equal(villagerFirst.players[0].role, 'villager')
    assert.equal(seerFirst.players[0].role, 'seer')
  })

  it('rejects invalid random-source values', () => {
    for (const value of [-0.1, 1, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => createTestGame(() => value), RangeError)
    }
  })

  it('rejects empty game IDs', () => {
    assert.throws(
      () =>
        createInitialGame({
          createGameId: () => ' ',
        }),
      /Game ID must not be empty/,
    )
  })
})

describe('getPlayerView', () => {
  it('keeps roles and night actions out of the in-progress public view', () => {
    const state = createTestGame(sequenceRandom([0, 0.99, 0.99, 0.99]))
    const view = getPlayerView(state, state.players[0].id)

    assert.equal(view.status, 'in-progress')
    assert.equal(view.myPlayer.role, 'seer')
    assert.ok(view.players.every((player) => !('role' in player)))
    assert.ok(!('nightActionHistory' in view))
    assert.ok(!('finalReveal' in view))
    assert.deepEqual(view.personalSeerResults, [])
  })

  it('returns only the viewer’s seer results and only revealed vote rounds', () => {
    const initialState = createTestGame(
      sequenceRandom([0, 0.99, 0.99, 0.99]),
    )
    const seerId = initialState.players[0].id
    const state: ActiveGameState = {
      ...initialState,
      phase: 'meeting',
      round: 2,
      nightActionHistory: [
        {
          id: 'seer-action-1',
          kind: 'seer',
          round: 1,
          actorId: seerId,
          targetId: 'ai-player-1',
          result: 'not-werewolf',
        },
      ],
      voteHistory: [
        {
          round: 1,
          revealed: true,
          votes: [
            {
              id: 'vote-1',
              voterId: 'human-player',
              targetId: 'ai-player-1',
            },
          ],
          tally: [
            { targetId: 'human-player', voteCount: 0 },
            { targetId: 'ai-player-1', voteCount: 1 },
            { targetId: 'ai-player-2', voteCount: 0 },
            { targetId: 'ai-player-3', voteCount: 0 },
            { targetId: 'ai-player-4', voteCount: 0 },
          ],
          eliminatedPlayerId: 'ai-player-1',
        },
        {
          round: 2,
          revealed: false,
          votes: [
            {
              id: 'unpublished-vote-id',
              voterId: 'unpublished-voter-id',
              targetId: 'unpublished-target-id',
            },
          ],
        },
      ],
    }

    const seerView = getPlayerView(state, seerId)
    const otherView = getPlayerView(state, 'ai-player-1')

    assert.deepEqual(seerView.personalSeerResults, [
      { round: 1, targetId: 'ai-player-1', result: 'not-werewolf' },
    ])
    assert.deepEqual(otherView.personalSeerResults, [])
    assert.deepEqual(seerView.voteHistory, [
      {
        round: 1,
        votes: [
          {
            id: 'vote-1',
            voterId: 'human-player',
            targetId: 'ai-player-1',
          },
        ],
        tally: [
          { targetId: 'human-player', voteCount: 0 },
          { targetId: 'ai-player-1', voteCount: 1 },
          { targetId: 'ai-player-2', voteCount: 0 },
          { targetId: 'ai-player-3', voteCount: 0 },
          { targetId: 'ai-player-4', voteCount: 0 },
        ],
        eliminatedPlayerId: 'ai-player-1',
      },
    ])

    const serializedView = JSON.stringify(seerView)
    assert.ok(!serializedView.includes('unpublished-vote-id'))
    assert.ok(!serializedView.includes('unpublished-voter-id'))
    assert.ok(!serializedView.includes('unpublished-target-id'))
  })

  it('reveals all roles and night actions only after the game ends', () => {
    const activeState = createTestGame(
      sequenceRandom([0, 0.99, 0.99, 0.99]),
    )
    const finishedState: FinishedGameState = {
      ...activeState,
      phase: 'finished',
      outcome: {
        winner: 'villagers',
        reason: 'werewolves-eliminated',
      },
      nightActionHistory: [
        {
          id: 'attack-1',
          kind: 'attack',
          round: 1,
          actorId: 'ai-player-1',
          targetId: 'ai-player-2',
        },
      ],
      voteHistory: [
        {
          round: 1,
          revealed: true,
          votes: [],
          tally: [],
          eliminatedPlayerId: null,
        },
      ],
    }
    const view = getPlayerView(finishedState, 'human-player')

    assert.ok(view.status === 'finished')
    assert.equal(view.outcome.winner, 'villagers')
    assert.equal(view.finalReveal.players.length, 5)
    assert.equal(view.finalReveal.players[0].role, 'seer')
    assert.equal(view.finalReveal.nightActionHistory.length, 1)
  })

  it('rejects viewers that are not in the game', () => {
    const state: GameState = createTestGame()

    assert.throws(() => getPlayerView(state, 'unknown-player'), /Unknown player ID/)
  })
})
