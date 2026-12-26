import { eliminatePlayer, transitionGamePhase } from './stateUpdates.ts'
import type {
  ActiveGameState,
  GameOutcome,
  GameState,
  GameStateBase,
  PlayerId,
} from './types.ts'

export function determineGameOutcome(
  state: Pick<GameStateBase, 'players'>,
): GameOutcome | null {
  const livingPlayers = state.players.filter((player) => player.isAlive)
  const werewolfCount = livingPlayers.filter(
    (player) => player.role === 'werewolf',
  ).length
  const otherLivingPlayerCount = livingPlayers.length - werewolfCount

  if (werewolfCount === 0) {
    return { winner: 'villagers', reason: 'werewolves-eliminated' }
  }
  if (werewolfCount >= otherLivingPlayerCount) {
    return { winner: 'werewolves', reason: 'parity-reached' }
  }
  return null
}

export function resolveMorning(state: ActiveGameState): GameState {
  if (state.phase !== 'morning') {
    throw new Error('Morning can only be resolved during the morning phase.')
  }
  if (state.deathAnnouncements.some(({ round }) => round === state.round)) {
    throw new Error(`Morning has already been resolved for round ${state.round}.`)
  }

  const attacks = state.nightActionHistory.filter(
    (action) => action.kind === 'attack' && action.round === state.round,
  )
  if (attacks.length > 1) {
    throw new Error(`Multiple attacks were recorded for round ${state.round}.`)
  }

  let updatedState = state
  const eliminatedPlayerIds: PlayerId[] = []
  const attack = attacks[0]

  if (attack) {
    const actor = state.players.find(({ id }) => id === attack.actorId)
    if (!actor || actor.role !== 'werewolf' || !actor.isAlive) {
      throw new Error('The recorded attack has an invalid werewolf actor.')
    }

    const target = state.players.find(({ id }) => id === attack.targetId)
    if (!target) {
      throw new Error(`Unknown attack target ID: ${attack.targetId}`)
    }
    if (target.id === actor.id) {
      throw new Error('The recorded attack targets the werewolf itself.')
    }

    if (target.isAlive) {
      updatedState = eliminatePlayer(state, target.id)
      eliminatedPlayerIds.push(target.id)
    }
  }

  const announcedState: ActiveGameState = {
    ...updatedState,
    deathAnnouncements: [
      ...updatedState.deathAnnouncements,
      { round: state.round, eliminatedPlayerIds },
    ],
  }
  const outcome = determineGameOutcome(announcedState)

  if (outcome) {
    return {
      ...announcedState,
      phase: 'finished',
      outcome,
    }
  }

  return transitionGamePhase(announcedState, 'meeting')
}
