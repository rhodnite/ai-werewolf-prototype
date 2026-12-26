import type { ActiveGameState, Player, Role } from './types.ts'

export type InitializeGameOptions = {
  random?: () => number
  createGameId?: () => string
}

const PLAYER_DEFINITIONS = [
  { id: 'human-player', displayName: 'あなた', kind: 'human' },
  { id: 'ai-player-1', displayName: 'AI 1', kind: 'ai' },
  { id: 'ai-player-2', displayName: 'AI 2', kind: 'ai' },
  { id: 'ai-player-3', displayName: 'AI 3', kind: 'ai' },
  { id: 'ai-player-4', displayName: 'AI 4', kind: 'ai' },
] as const

const ROLE_COMPOSITION: readonly Role[] = [
  'villager',
  'villager',
  'villager',
  'werewolf',
  'seer',
]

function shuffledRoles(random: () => number): Role[] {
  const roles = [...ROLE_COMPOSITION]

  for (let index = roles.length - 1; index > 0; index -= 1) {
    const sample = random()
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('Random source must return a finite number in [0, 1).')
    }

    const swapIndex = Math.floor(sample * (index + 1))
    ;[roles[index], roles[swapIndex]] = [roles[swapIndex], roles[index]]
  }

  return roles
}

export function createInitialGame(
  options: InitializeGameOptions = {},
): ActiveGameState {
  const gameId = (options.createGameId ?? (() => crypto.randomUUID()))()
  if (gameId.trim().length === 0) {
    throw new Error('Game ID must not be empty.')
  }

  const roles = shuffledRoles(options.random ?? Math.random)
  const players: Player[] = PLAYER_DEFINITIONS.map((definition, index) => ({
    ...definition,
    role: roles[index],
    isAlive: true,
  }))

  return {
    gameId,
    phase: 'night',
    round: 1,
    players,
    meetingOrderHistory: [],
    speechHistory: [],
    voteHistory: [],
    nightActionHistory: [],
    deathAnnouncements: [],
    outcome: null,
  }
}
