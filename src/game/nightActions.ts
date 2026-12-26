import type {
  ActiveGameState,
  GameState,
  NightActionRecord,
  PersonalSeerResult,
  Player,
  PlayerId,
  SeerActionRecord,
} from './types.ts'

export type NightActionSelection = {
  actorId: PlayerId
  targetId: PlayerId
}

export type NightActionSelections = {
  attack?: NightActionSelection
  seer?: NightActionSelection
}

function validateActionSelection(
  state: ActiveGameState,
  kind: 'attack' | 'seer',
  role: Player['role'],
  selection: NightActionSelection | undefined,
): NightActionRecord | undefined {
  const actor = state.players.find(
    (player) => player.role === role && player.isAlive,
  )

  if (!actor) {
    if (selection) {
      throw new Error(`No living ${role} can perform a ${kind} action.`)
    }
    return undefined
  }

  if (!selection) {
    throw new Error(`A living ${role} must provide a ${kind} action.`)
  }
  if (selection.actorId !== actor.id) {
    throw new Error(`Invalid ${kind} actor: ${selection.actorId}`)
  }
  if (
    state.nightActionHistory.some(
      (action) =>
        action.kind === kind &&
        action.actorId === actor.id &&
        action.round === state.round,
    )
  ) {
    throw new Error(`The ${kind} action has already been recorded this night.`)
  }

  const target = state.players.find(
    (player) => player.id === selection.targetId,
  )
  if (!target) {
    throw new Error(`Unknown ${kind} target ID: ${selection.targetId}`)
  }
  if (!target.isAlive) {
    throw new Error(`Cannot choose an eliminated ${kind} target.`)
  }
  if (target.id === actor.id) {
    throw new Error(`A ${role} cannot choose themselves as a ${kind} target.`)
  }

  const id = `${state.gameId}-round-${state.round}-${kind}`
  if (kind === 'attack') {
    return {
      id,
      kind,
      round: state.round,
      actorId: actor.id,
      targetId: target.id,
    }
  }

  return {
    id,
    kind,
    round: state.round,
    actorId: actor.id,
    targetId: target.id,
    result: target.role === 'werewolf' ? 'werewolf' : 'not-werewolf',
  }
}

export function resolveNightActions(
  state: ActiveGameState,
  selections: NightActionSelections,
): ActiveGameState {
  if (state.phase !== 'night') {
    throw new Error('Night actions can only be resolved during the night.')
  }

  const attack = validateActionSelection(
    state,
    'attack',
    'werewolf',
    selections.attack,
  )
  const seer = validateActionSelection(
    state,
    'seer',
    'seer',
    selections.seer,
  )
  const actions = [attack, seer].filter(
    (action): action is NightActionRecord => action !== undefined,
  )

  return {
    ...state,
    nightActionHistory: [...state.nightActionHistory, ...actions],
  }
}

export function getPersonalSeerResults(
  state: GameState,
  viewerId: PlayerId,
): readonly PersonalSeerResult[] {
  const viewer = state.players.find((player) => player.id === viewerId)
  if (!viewer) {
    throw new Error(`Unknown player ID: ${viewerId}`)
  }
  if (viewer.role !== 'seer') {
    return []
  }

  return state.nightActionHistory
    .filter(
      (action): action is SeerActionRecord =>
        action.kind === 'seer' && action.actorId === viewerId,
    )
    .map(({ round, targetId, result }) => ({ round, targetId, result }))
}
