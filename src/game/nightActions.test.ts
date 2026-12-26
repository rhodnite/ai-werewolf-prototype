import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInitialGame } from './initializeGame.ts'
import { getPlayerView } from './playerView.ts'
import { eliminatePlayer } from './stateUpdates.ts'
import {
  getPersonalSeerResults,
  resolveNightActions,
} from './nightActions.ts'

function createTestGame() {
  return createInitialGame({
    random: () => 0.5,
    createGameId: () => 'night-action-test',
  })
}

function getRolePlayer(
  state: ReturnType<typeof createTestGame>,
  role: 'werewolf' | 'seer',
) {
  const player = state.players.find((candidate) => candidate.role === role)
  assert.ok(player)
  return player
}

function getVillager(state: ReturnType<typeof createTestGame>) {
  const player = state.players.find((candidate) => candidate.role === 'villager')
  assert.ok(player)
  return player
}

describe('resolveNightActions', () => {
  it('records a werewolf attack and the seer result without mutating the state', () => {
    const state = createTestGame()
    const werewolf = getRolePlayer(state, 'werewolf')
    const seer = getRolePlayer(state, 'seer')
    const villager = getVillager(state)

    const resolved = resolveNightActions(state, {
      attack: { actorId: werewolf.id, targetId: villager.id },
      seer: { actorId: seer.id, targetId: werewolf.id },
    })

    assert.deepEqual(resolved.nightActionHistory, [
      {
        id: 'night-action-test-round-1-attack',
        kind: 'attack',
        round: 1,
        actorId: werewolf.id,
        targetId: villager.id,
      },
      {
        id: 'night-action-test-round-1-seer',
        kind: 'seer',
        round: 1,
        actorId: seer.id,
        targetId: werewolf.id,
        result: 'werewolf',
      },
    ])
    assert.notStrictEqual(resolved, state)
    assert.notStrictEqual(resolved.nightActionHistory, state.nightActionHistory)
    assert.deepEqual(state.nightActionHistory, [])
    assert.ok(state.players.every(({ isAlive }) => isAlive))
  })

  it('rejects selecting oneself as an attack or seer target', () => {
    const state = createTestGame()
    const werewolf = getRolePlayer(state, 'werewolf')
    const seer = getRolePlayer(state, 'seer')

    assert.throws(
      () =>
        resolveNightActions(state, {
          attack: { actorId: werewolf.id, targetId: werewolf.id },
          seer: { actorId: seer.id, targetId: werewolf.id },
        }),
      /cannot choose themselves/,
    )
    assert.throws(
      () =>
        resolveNightActions(state, {
          attack: { actorId: werewolf.id, targetId: seer.id },
          seer: { actorId: seer.id, targetId: seer.id },
        }),
      /cannot choose themselves/,
    )
    assert.deepEqual(state.nightActionHistory, [])
  })

  it('rejects unknown and eliminated targets', () => {
    const state = createTestGame()
    const werewolf = getRolePlayer(state, 'werewolf')
    const seer = getRolePlayer(state, 'seer')
    const villager = getVillager(state)
    const withEliminatedTarget = {
      ...state,
      players: state.players.map((player) =>
        player.id === villager.id ? { ...player, isAlive: false } : player,
      ),
    }

    assert.throws(
      () =>
        resolveNightActions(state, {
          attack: { actorId: werewolf.id, targetId: 'missing-player' },
          seer: { actorId: seer.id, targetId: villager.id },
        }),
      /Unknown attack target ID/,
    )
    assert.throws(
      () =>
        resolveNightActions(withEliminatedTarget, {
          attack: { actorId: werewolf.id, targetId: villager.id },
          seer: { actorId: seer.id, targetId: werewolf.id },
        }),
      /eliminated attack target/,
    )
    assert.throws(
      () =>
        resolveNightActions(withEliminatedTarget, {
          attack: { actorId: werewolf.id, targetId: seer.id },
          seer: { actorId: seer.id, targetId: villager.id },
        }),
      /eliminated seer target/,
    )
  })

  it('rejects invalid actors, missing actions, and non-night resolution', () => {
    const state = createTestGame()
    const werewolf = getRolePlayer(state, 'werewolf')
    const seer = getRolePlayer(state, 'seer')
    const villager = getVillager(state)
    const selections = {
      attack: { actorId: werewolf.id, targetId: villager.id },
      seer: { actorId: seer.id, targetId: villager.id },
    }

    assert.throws(
      () =>
        resolveNightActions(state, {
          ...selections,
          attack: { ...selections.attack, actorId: seer.id },
        }),
      /Invalid attack actor/,
    )
    assert.throws(
      () => resolveNightActions(state, { attack: selections.attack }),
      /must provide a seer action/,
    )
    assert.throws(
      () =>
        resolveNightActions(
          { ...state, phase: 'meeting' },
          selections,
        ),
      /only be resolved during the night/,
    )
  })

  it('allows the seer to receive the result even when attacked that night', () => {
    const state = createTestGame()
    const werewolf = getRolePlayer(state, 'werewolf')
    const seer = getRolePlayer(state, 'seer')
    const resolved = resolveNightActions(state, {
      attack: { actorId: werewolf.id, targetId: seer.id },
      seer: { actorId: seer.id, targetId: werewolf.id },
    })
    const seerResults = getPersonalSeerResults(resolved, seer.id)
    const seerView = getPlayerView(resolved, seer.id)
    const otherView = getPlayerView(resolved, werewolf.id)

    assert.deepEqual(seerResults, [
      { round: 1, targetId: werewolf.id, result: 'werewolf' },
    ])
    assert.deepEqual(seerView.personalSeerResults, seerResults)
    assert.deepEqual(otherView.personalSeerResults, [])
    assert.ok(!('nightActionHistory' in seerView))
    assert.ok(!('nightActionHistory' in otherView))
    assert.equal(
      resolved.players.find(({ id }) => id === seer.id)?.isAlive,
      true,
    )
  })

  it('preserves only the seer’s personal information after the seer is eliminated', () => {
    const state = createTestGame()
    const werewolf = getRolePlayer(state, 'werewolf')
    const seer = getRolePlayer(state, 'seer')
    const resolved = resolveNightActions(state, {
      attack: { actorId: werewolf.id, targetId: seer.id },
      seer: { actorId: seer.id, targetId: werewolf.id },
    })

    const resultBeforeElimination = getPersonalSeerResults(
      resolved,
      seer.id,
    )
    assert.deepEqual(resultBeforeElimination, [
      { round: 1, targetId: werewolf.id, result: 'werewolf' },
    ])

    const eliminated = eliminatePlayer(resolved, seer.id)
    const seerView = getPlayerView(eliminated, seer.id)
    const otherView = getPlayerView(eliminated, werewolf.id)

    assert.equal(
      eliminated.players.find(({ id }) => id === seer.id)?.isAlive,
      false,
    )
    assert.deepEqual(
      getPersonalSeerResults(eliminated, seer.id),
      resultBeforeElimination,
    )
    assert.equal(seerView.myPlayer.role, 'seer')
    assert.deepEqual(seerView.personalSeerResults, resultBeforeElimination)
    assert.ok(seerView.players.every((player) => !('role' in player)))
    assert.deepEqual(otherView.personalSeerResults, [])
    assert.ok(otherView.players.every((player) => !('role' in player)))
    assert.ok(!('nightActionHistory' in seerView))
    assert.ok(!('nightActionHistory' in otherView))
    assert.deepEqual(state.nightActionHistory, [])
    assert.ok(state.players.find(({ id }) => id === seer.id)?.isAlive)
  })

  it('does not give seer results to a non-seer or allow duplicate actions', () => {
    const state = createTestGame()
    const werewolf = getRolePlayer(state, 'werewolf')
    const seer = getRolePlayer(state, 'seer')
    const villager = getVillager(state)
    const resolved = resolveNightActions(state, {
      attack: { actorId: werewolf.id, targetId: seer.id },
      seer: { actorId: seer.id, targetId: villager.id },
    })

    assert.deepEqual(getPersonalSeerResults(resolved, villager.id), [])
    assert.throws(
      () =>
        resolveNightActions(resolved, {
          attack: { actorId: werewolf.id, targetId: villager.id },
          seer: { actorId: seer.id, targetId: werewolf.id },
        }),
      /already been recorded this night/,
    )
  })
})

describe('getPersonalSeerResults', () => {
  it('rejects a viewer that is not in the game', () => {
    assert.throws(
      () => getPersonalSeerResults(createTestGame(), 'unknown-player'),
      /Unknown player ID/,
    )
  })
})
