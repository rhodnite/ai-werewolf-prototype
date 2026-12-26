import { transitionGamePhase } from './stateUpdates.ts'
import type {
  ActiveGameState,
  MeetingOrderRecord,
  PlayerId,
} from './types.ts'

export type MeetingTurn =
  | {
      status: 'waiting-for-human-input' | 'awaiting-ai-speech'
      round: number
      speakerId: PlayerId
      speakerIndex: number
    }
  | {
      status: 'complete'
      round: number
    }

function getMeetingOrder(state: ActiveGameState): MeetingOrderRecord {
  const orders = state.meetingOrderHistory.filter(
    ({ round }) => round === state.round,
  )
  if (orders.length !== 1) {
    throw new Error(
      orders.length === 0
        ? `Meeting order is not set for round ${state.round}.`
        : `Multiple meeting orders exist for round ${state.round}.`,
    )
  }

  const order = orders[0]
  const livingIds = state.players
    .filter((player) => player.isAlive)
    .map((player) => player.id)
  const orderedIds = new Set(order.speakerIds)

  if (
    livingIds.length === 0 ||
    orderedIds.size !== order.speakerIds.length ||
    order.speakerIds.length !== livingIds.length ||
    livingIds.some((id) => !orderedIds.has(id))
  ) {
    throw new Error(`Meeting order is inconsistent for round ${state.round}.`)
  }

  return order
}

function getSpokenPlayersInOrder(
  state: ActiveGameState,
  order: MeetingOrderRecord,
): readonly PlayerId[] {
  const speeches = state.speechHistory.filter(
    ({ round }) => round === state.round,
  )

  if (
    speeches.length > order.speakerIds.length ||
    speeches.some(
      ({ speakerId }, index) => order.speakerIds[index] !== speakerId,
    )
  ) {
    throw new Error(`Speech history is inconsistent for round ${state.round}.`)
  }

  return speeches.map(({ speakerId }) => speakerId)
}

export function determineMeetingOrder(
  state: ActiveGameState,
  random: () => number = Math.random,
): ActiveGameState {
  if (state.phase !== 'meeting') {
    throw new Error('Meeting order can only be set during the meeting phase.')
  }

  const existingOrders = state.meetingOrderHistory.filter(
    ({ round }) => round === state.round,
  )
  if (existingOrders.length > 0) {
    getMeetingOrder(state)
    return state
  }
  if (state.speechHistory.some(({ round }) => round === state.round)) {
    throw new Error(
      `Speech already exists without a meeting order for round ${state.round}.`,
    )
  }

  const speakers = state.players
    .filter((player) => player.isAlive)
    .map((player) => player.id)
  if (speakers.length === 0) {
    throw new Error('Cannot set a meeting order with no living players.')
  }
  if (new Set(speakers).size !== speakers.length) {
    throw new Error('Cannot set a meeting order with duplicate player IDs.')
  }

  for (let index = speakers.length - 1; index > 0; index -= 1) {
    const sample = random()
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new RangeError('Random source must return a finite number in [0, 1).')
    }

    const swapIndex = Math.floor(sample * (index + 1))
    ;[speakers[index], speakers[swapIndex]] = [
      speakers[swapIndex],
      speakers[index],
    ]
  }

  return {
    ...state,
    meetingOrderHistory: [
      ...state.meetingOrderHistory,
      { round: state.round, speakerIds: speakers },
    ],
  }
}

export function hasSpokenInMeeting(
  state: ActiveGameState,
  playerId: PlayerId,
): boolean {
  if (state.phase !== 'meeting') {
    throw new Error('Speaking status is only available during the meeting phase.')
  }
  if (!state.players.some(({ id }) => id === playerId)) {
    throw new Error(`Unknown player ID: ${playerId}`)
  }

  return state.speechHistory.some(
    (speech) => speech.round === state.round && speech.speakerId === playerId,
  )
}

export function getCurrentMeetingTurn(state: ActiveGameState): MeetingTurn {
  if (state.phase !== 'meeting') {
    throw new Error('Meeting turn is only available during the meeting phase.')
  }

  const order = getMeetingOrder(state)
  const spokenPlayers = getSpokenPlayersInOrder(state, order)
  if (spokenPlayers.length === order.speakerIds.length) {
    return { status: 'complete', round: state.round }
  }

  const speakerIndex = spokenPlayers.length
  const speakerId = order.speakerIds[speakerIndex]
  const speaker = state.players.find(({ id }) => id === speakerId)
  if (!speaker || !speaker.isAlive) {
    throw new Error(`Meeting speaker is not alive: ${speakerId}`)
  }

  return {
    status:
      speaker.kind === 'human'
        ? 'waiting-for-human-input'
        : 'awaiting-ai-speech',
    round: state.round,
    speakerId,
    speakerIndex,
  }
}

export function recordMeetingSpeech(
  state: ActiveGameState,
  speakerId: PlayerId,
  text: string,
): ActiveGameState {
  if (state.phase !== 'meeting') {
    throw new Error('Speeches can only be recorded during the meeting phase.')
  }

  const speaker = state.players.find(({ id }) => id === speakerId)
  if (!speaker) {
    throw new Error(`Unknown player ID: ${speakerId}`)
  }
  if (!speaker.isAlive) {
    throw new Error(`Eliminated player cannot speak: ${speakerId}`)
  }

  if (hasSpokenInMeeting(state, speakerId)) {
    throw new Error(`Player has already spoken this meeting: ${speakerId}`)
  }

  const turn = getCurrentMeetingTurn(state)
  if (turn.status === 'complete' || turn.speakerId !== speakerId) {
    throw new Error(`Player is speaking out of order: ${speakerId}`)
  }

  const speechId = `${state.gameId}-round-${state.round}-speech-${turn.speakerIndex + 1}`
  if (state.speechHistory.some(({ id }) => id === speechId)) {
    throw new Error(`Speech ID already exists: ${speechId}`)
  }

  return {
    ...state,
    speechHistory: [
      ...state.speechHistory,
      {
        id: speechId,
        round: state.round,
        speakerId,
        text,
      },
    ],
  }
}

export function advanceMeetingToVoting(
  state: ActiveGameState,
): ActiveGameState {
  return transitionGamePhase(state, 'voting')
}
