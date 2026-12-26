export type GameId = string
export type PlayerId = string

export type Role = 'villager' | 'werewolf' | 'seer'
export type PlayerKind = 'human' | 'ai'
export type GamePhase = 'night' | 'morning' | 'meeting' | 'voting' | 'finished'
export type Faction = 'villagers' | 'werewolves'

export type Player = {
  id: PlayerId
  displayName: string
  kind: PlayerKind
  role: Role
  isAlive: boolean
}

export type SpeechRecord = {
  id: string
  round: number
  speakerId: PlayerId
  text: string
}

export type MeetingOrderRecord = {
  round: number
  speakerIds: readonly PlayerId[]
}

export type VoteRecord = {
  id: string
  voterId: PlayerId
  targetId: PlayerId
}

export type VoteTallyRecord = {
  targetId: PlayerId
  voteCount: number
}

export type PendingVoteRoundRecord = {
  round: number
  votes: readonly VoteRecord[]
  revealed: false
}

export type RevealedVoteRoundRecord = {
  round: number
  votes: readonly VoteRecord[]
  revealed: true
  tally: readonly VoteTallyRecord[]
  eliminatedPlayerId: PlayerId | null
}

export type VoteRoundRecord = PendingVoteRoundRecord | RevealedVoteRoundRecord

export type AttackActionRecord = {
  id: string
  kind: 'attack'
  round: number
  actorId: PlayerId
  targetId: PlayerId
}

export type SeerActionRecord = {
  id: string
  kind: 'seer'
  round: number
  actorId: PlayerId
  targetId: PlayerId
  result: 'werewolf' | 'not-werewolf'
}

export type NightActionRecord = AttackActionRecord | SeerActionRecord

export type DeathAnnouncementRecord = {
  round: number
  eliminatedPlayerIds: readonly PlayerId[]
}

export type GameOutcome = {
  winner: Faction
  reason: 'werewolves-eliminated' | 'parity-reached'
}

export type GameStateBase = {
  gameId: GameId
  round: number
  players: readonly Player[]
  meetingOrderHistory: readonly MeetingOrderRecord[]
  speechHistory: readonly SpeechRecord[]
  voteHistory: readonly VoteRoundRecord[]
  nightActionHistory: readonly NightActionRecord[]
  deathAnnouncements: readonly DeathAnnouncementRecord[]
}

export type ActiveGameState = GameStateBase & {
  phase: Exclude<GamePhase, 'finished'>
  outcome: null
}

export type FinishedGameState = GameStateBase & {
  phase: 'finished'
  outcome: GameOutcome
}

export type GameState = ActiveGameState | FinishedGameState

export type PublicPlayer = Pick<
  Player,
  'id' | 'displayName' | 'kind' | 'isAlive'
>

export type PersonalSeerResult = Pick<
  SeerActionRecord,
  'round' | 'targetId' | 'result'
>

export type PublicVoteRound = Pick<
  RevealedVoteRoundRecord,
  'round' | 'votes' | 'tally' | 'eliminatedPlayerId'
>

export type PlayerViewBase = {
  gameId: GameId
  phase: GamePhase
  round: number
  players: readonly PublicPlayer[]
  meetingOrderHistory: readonly MeetingOrderRecord[]
  myPlayer: Player
  speechHistory: readonly SpeechRecord[]
  voteHistory: readonly PublicVoteRound[]
  personalSeerResults: readonly PersonalSeerResult[]
  deathAnnouncements: readonly DeathAnnouncementRecord[]
}

export type InProgressPlayerView = PlayerViewBase & {
  status: 'in-progress'
  phase: Exclude<GamePhase, 'finished'>
  outcome: null
  finalReveal?: never
}

export type FinishedPlayerView = PlayerViewBase & {
  status: 'finished'
  phase: 'finished'
  outcome: GameOutcome
  finalReveal: {
    players: readonly Player[]
    nightActionHistory: readonly NightActionRecord[]
    voteHistory: readonly VoteRoundRecord[]
  }
}

export type PlayerView = InProgressPlayerView | FinishedPlayerView
