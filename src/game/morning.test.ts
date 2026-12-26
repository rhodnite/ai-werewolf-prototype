import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInitialGame } from './initializeGame.ts'
import {
  getPersonalSeerResults,
  resolveNightActions,
} from './nightActions.ts'
import { determineGameOutcome, resolveMorning } from './morning.ts'
import { getPlayerView } from './playerView.ts'
import { transitionGamePhase } from './stateUpdates.ts'
import type { ActiveGameState, PlayerId } from './types.ts'

function createTestGame() {
  return createInitialGame({
    random: () => 0.5,
    createGameId: () => 'morning-test',
  })
}

function playerWithRole(
  state: ActiveGameState,
  role: 'werewolf' | 'seer' | 'villager',
) {
  const player = state.players.find((candidate) => candidate.role === role)
  assert.ok(player)
  return player
}

function resolveAttack(state: ActiveGameState, targetId: PlayerId) {
  const werewolf = playerWithRole(state, 'werewolf')
  const seer = playerWithRole(state, 'seer')
  const seerTarget = state.players.find(
    (player) =>
      player.id !== seer.id &&
      player.id !== targetId &&
      player.isAlive,
  )
  assert.ok(seerTarget)

  return resolveNightActions(state, {
    attack: { actorId: werewolf.id, targetId },
    seer: { actorId: seer.id, targetId: seerTarget.id },
  })
}

function setAlivePlayers(
  state: ActiveGameState,
  aliveIds: readonly PlayerId[],
): ActiveGameState {
  const alive = new Set(aliveIds)
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      isAlive: alive.has(player.id),
    })),
  }
}

describe('determineGameOutcome', () => {
  it('declares a villager victory when no werewolves are alive', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const survivors = state.players
      .filter((player) => player.id !== werewolf.id)
      .map(({ id }) => id)

    assert.deepEqual(
      determineGameOutcome(setAlivePlayers(state, survivors)),
      { winner: 'villagers', reason: 'werewolves-eliminated' },
    )
  })

  it('declares a werewolf victory at parity, including a living seer', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const seer = playerWithRole(state, 'seer')

    assert.deepEqual(
      determineGameOutcome(setAlivePlayers(state, [werewolf.id, seer.id])),
      { winner: 'werewolves', reason: 'parity-reached' },
    )
  })

  it('declares a werewolf victory when werewolves outnumber other survivors', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')

    assert.deepEqual(
      determineGameOutcome(setAlivePlayers(state, [werewolf.id])),
      { winner: 'werewolves', reason: 'parity-reached' },
    )
  })

  it('returns no outcome while other living players outnumber werewolves', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const villagers = state.players
      .filter((player) => player.role !== 'werewolf')
      .slice(0, 2)

    assert.equal(
      determineGameOutcome(
        setAlivePlayers(state, [werewolf.id, ...villagers.map(({ id }) => id)]),
      ),
      null,
    )
  })
})

describe('resolveMorning', () => {
  it('eliminates and publicly announces only the recorded attack target', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const target = playerWithRole(state, 'villager')
    const otherLivingIds = state.players
      .filter((player) => player.id !== target.id)
      .map(({ id }) => id)
    const withAttack = resolveAttack(state, target.id)
    const morning = transitionGamePhase(withAttack, 'morning')

    const resolved = resolveMorning(morning)

    assert.equal(resolved.phase, 'meeting')
    assert.equal(
      resolved.players.find(({ id }) => id === target.id)?.isAlive,
      false,
    )
    assert.ok(
      otherLivingIds.every(
        (id) => resolved.players.find((player) => player.id === id)?.isAlive,
      ),
    )
    assert.equal(
      resolved.players.find(({ id }) => id === werewolf.id)?.isAlive,
      true,
    )
    assert.deepEqual(resolved.deathAnnouncements, [
      { round: 1, eliminatedPlayerIds: [target.id] },
    ])

    for (const player of state.players) {
      const view = getPlayerView(resolved, player.id)
      assert.deepEqual(view.deathAnnouncements, resolved.deathAnnouncements)
      assert.ok(!('nightActionHistory' in view))
    }
  })

  it('records an empty announcement when there is no attack', () => {
    const state = createTestGame()
    const resolved = resolveMorning(transitionGamePhase(state, 'morning'))

    assert.equal(resolved.phase, 'meeting')
    assert.deepEqual(resolved.deathAnnouncements, [
      { round: 1, eliminatedPlayerIds: [] },
    ])
    assert.ok(resolved.players.every(({ isAlive }) => isAlive))
  })

  it('does not re-eliminate or re-announce a target that is already dead', () => {
    const state = createTestGame()
    const target = playerWithRole(state, 'villager')
    const withAttack = resolveAttack(state, target.id)
    const alreadyDead = setAlivePlayers(
      withAttack,
      withAttack.players
        .filter((player) => player.id !== target.id)
        .map(({ id }) => id),
    )
    const morning = transitionGamePhase(alreadyDead, 'morning')

    const resolved = resolveMorning(morning)

    assert.equal(resolved.phase, 'meeting')
    assert.equal(
      resolved.players.find(({ id }) => id === target.id)?.isAlive,
      false,
    )
    assert.deepEqual(resolved.deathAnnouncements, [
      { round: 1, eliminatedPlayerIds: [] },
    ])
  })

  it('keeps the seer result available before and after the attacked seer is eliminated', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const seer = playerWithRole(state, 'seer')
    const withActions = resolveNightActions(state, {
      attack: { actorId: werewolf.id, targetId: seer.id },
      seer: { actorId: seer.id, targetId: werewolf.id },
    })
    const beforeMorning = transitionGamePhase(withActions, 'morning')
    const resultBeforeMorning = getPersonalSeerResults(beforeMorning, seer.id)

    assert.deepEqual(resultBeforeMorning, [
      { round: 1, targetId: werewolf.id, result: 'werewolf' },
    ])

    const resolved = resolveMorning(beforeMorning)
    const seerView = getPlayerView(resolved, seer.id)
    const otherView = getPlayerView(resolved, werewolf.id)

    assert.equal(resolved.phase, 'meeting')
    assert.equal(
      resolved.players.find(({ id }) => id === seer.id)?.isAlive,
      false,
    )
    assert.deepEqual(
      getPersonalSeerResults(resolved, seer.id),
      resultBeforeMorning,
    )
    assert.equal(seerView.myPlayer.role, 'seer')
    assert.deepEqual(seerView.personalSeerResults, resultBeforeMorning)
    assert.deepEqual(otherView.personalSeerResults, [])
    assert.ok(seerView.players.every((player) => !('role' in player)))
    assert.ok(otherView.players.every((player) => !('role' in player)))
  })

  it('finishes with the village victory when the last werewolf is already dead', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const survivors = state.players
      .filter((player) => player.id !== werewolf.id)
      .map(({ id }) => id)
    const morning = transitionGamePhase(
      setAlivePlayers(state, survivors),
      'morning',
    )

    const resolved = resolveMorning(morning)

    assert.equal(resolved.phase, 'finished')
    assert.deepEqual(resolved.outcome, {
      winner: 'villagers',
      reason: 'werewolves-eliminated',
    })
    assert.deepEqual(resolved.deathAnnouncements, [
      { round: 1, eliminatedPlayerIds: [] },
    ])
  })

  it('finishes with a werewolf victory when the attack reaches parity', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const target = playerWithRole(state, 'villager')
    const seer = playerWithRole(state, 'seer')
    const aliveState = setAlivePlayers(state, [
      werewolf.id,
      target.id,
      seer.id,
    ])
    const withAttack = resolveAttack(aliveState, target.id)
    const resolved = resolveMorning(transitionGamePhase(withAttack, 'morning'))

    assert.equal(resolved.phase, 'finished')
    assert.deepEqual(resolved.outcome, {
      winner: 'werewolves',
      reason: 'parity-reached',
    })
  })

  it('rejects invalid phases and inconsistent attack history without mutation', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const target = playerWithRole(state, 'villager')
    const attack = {
      id: 'attack-1',
      kind: 'attack' as const,
      round: 1,
      actorId: werewolf.id,
      targetId: target.id,
    }
    const morning = transitionGamePhase(state, 'morning')

    assert.throws(
      () => resolveMorning(state),
      /only be resolved during the morning phase/,
    )
    assert.throws(
      () =>
        resolveMorning({
          ...morning,
          nightActionHistory: [attack, { ...attack, id: 'attack-2' }],
        }),
      /Multiple attacks were recorded/,
    )
    assert.throws(
      () =>
        resolveMorning({
          ...morning,
          nightActionHistory: [{ ...attack, targetId: 'missing-player' }],
        }),
      /Unknown attack target ID/,
    )
    assert.throws(
      () =>
        resolveMorning({
          ...morning,
          deathAnnouncements: [
            { round: 1, eliminatedPlayerIds: [] },
          ],
        }),
      /already been resolved/,
    )
    assert.ok(state.players.every(({ isAlive }) => isAlive))
    assert.deepEqual(state.deathAnnouncements, [])
    assert.deepEqual(state.nightActionHistory, [])
  })

  it('does not mutate the source state while resolving the morning', () => {
    const state = createTestGame()
    const target = playerWithRole(state, 'villager')
    const morning = transitionGamePhase(resolveAttack(state, target.id), 'morning')

    const resolved = resolveMorning(morning)

    assert.notStrictEqual(resolved, morning)
    assert.notStrictEqual(resolved.players, morning.players)
    assert.notStrictEqual(
      resolved.deathAnnouncements,
      morning.deathAnnouncements,
    )
    assert.ok(morning.players.find(({ id }) => id === target.id)?.isAlive)
    assert.deepEqual(morning.deathAnnouncements, [])
  })
})
