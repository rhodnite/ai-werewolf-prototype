import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createInitialGame } from './initializeGame.ts'
import { determineMeetingOrder, recordMeetingSpeech } from './meeting.ts'
import { getPlayerView } from './playerView.ts'
import { transitionGamePhase } from './stateUpdates.ts'
import { submitVote } from './voting.ts'
import type { ActiveGameState, GameState, PlayerId } from './types.ts'

function createTestGame() {
  return createInitialGame({
    random: () => 0.5,
    createGameId: () => 'voting-test',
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

function createVotingState(
  state: ActiveGameState = createTestGame(),
  livingIds: readonly PlayerId[] = state.players.map(({ id }) => id),
): ActiveGameState {
  const living = new Set(livingIds)
  const players = state.players.map((player) => ({
    ...player,
    isAlive: living.has(player.id),
  }))
  const morning = transitionGamePhase({ ...state, players }, 'morning')
  const meeting = transitionGamePhase(morning, 'meeting')
  const ordered = determineMeetingOrder(meeting, () => 0)
  const completedMeeting = ordered.meetingOrderHistory[0].speakerIds.reduce(
    (currentState, speakerId) =>
      recordMeetingSpeech(currentState, speakerId, 'test speech'),
    ordered,
  )

  return transitionGamePhase(completedMeeting, 'voting')
}

function submitVotesInOrder(
  state: GameState,
  ballots: readonly (readonly [PlayerId, PlayerId])[],
): GameState {
  return ballots.reduce(
    (currentState, [voterId, targetId]) =>
      submitVote(currentState, voterId, targetId),
    state,
  )
}

describe('submitVote', () => {
  it('accepts a living player vote as hidden pending data without mutating the source', () => {
    const state = createVotingState()
    const voter = state.players[0]
    const target = state.players[1]

    const updated = submitVote(state, voter.id, target.id)
    const voterView = getPlayerView(updated, voter.id)
    const otherView = getPlayerView(updated, target.id)

    assert.equal(updated.phase, 'voting')
    assert.equal(updated.voteHistory.length, 1)
    assert.equal(updated.voteHistory[0].revealed, false)
    assert.deepEqual(updated.voteHistory[0].votes, [
      {
        id: 'voting-test-round-1-vote-1',
        voterId: voter.id,
        targetId: target.id,
      },
    ])
    assert.deepEqual(voterView.voteHistory, [])
    assert.deepEqual(otherView.voteHistory, [])
    assert.deepEqual(state.voteHistory, [])
    assert.equal(state.phase, 'voting')
  })

  it('rejects self votes, unknown voters, and eliminated voters', () => {
    const state = createVotingState()
    const deadVoterId = state.players[4].id
    const withEliminatedPlayer: ActiveGameState = {
      ...state,
      players: state.players.map((player) =>
        player.id === deadVoterId ? { ...player, isAlive: false } : player,
      ),
    }

    assert.throws(
      () => submitVote(state, state.players[0].id, state.players[0].id),
      /cannot vote for themselves/,
    )
    assert.throws(
      () => submitVote(state, 'unknown-voter', state.players[0].id),
      /Unknown voter ID/,
    )
    assert.throws(
      () =>
        submitVote(
          withEliminatedPlayer,
          deadVoterId,
          state.players[0].id,
        ),
      /Eliminated player cannot vote/,
    )
  })

  it('rejects unknown and eliminated vote targets', () => {
    const state = createVotingState()
    const voterId = state.players[0].id
    const eliminatedTargetId = state.players[4].id
    const withEliminatedTarget: ActiveGameState = {
      ...state,
      players: state.players.map((player) =>
        player.id === eliminatedTargetId
          ? { ...player, isAlive: false }
          : player,
      ),
    }

    assert.throws(
      () => submitVote(state, voterId, 'unknown-target'),
      /Unknown vote target ID/,
    )
    assert.throws(
      () =>
        submitVote(withEliminatedTarget, voterId, eliminatedTargetId),
      /Cannot vote for an eliminated player/,
    )
  })

  it('rejects duplicate votes and voting outside the voting phase', () => {
    const state = createVotingState()
    const first = submitVote(state, state.players[0].id, state.players[1].id)

    assert.throws(
      () => submitVote(first, state.players[0].id, state.players[2].id),
      /already voted/,
    )
    assert.throws(
      () =>
        submitVote(
          { ...state, phase: 'meeting' },
          state.players[0].id,
          state.players[1].id,
        ),
      /only be submitted during the voting phase/,
    )
    assert.deepEqual(first.voteHistory[0].votes, [
      {
        id: 'voting-test-round-1-vote-1',
        voterId: state.players[0].id,
        targetId: state.players[1].id,
      },
    ])
  })

  it('does not reveal or resolve a ballot until every living player has voted', () => {
    const state = createVotingState()
    const target = playerWithRole(state, 'villager')
    let pending: GameState = state

    for (const voter of state.players.slice(0, -1)) {
      const targetId = voter.id === target.id
        ? playerWithRole(state, 'seer').id
        : target.id
      pending = submitVote(pending, voter.id, targetId)
      assert.equal(pending.phase, 'voting')
      assert.equal(pending.voteHistory.at(-1)?.revealed, false)
      assert.deepEqual(
        getPlayerView(pending, state.players[0].id).voteHistory,
        [],
      )
    }

    assert.equal(pending.voteHistory[0].votes.length, state.players.length - 1)
    assert.equal(state.players.find(({ id }) => id === target.id)?.isAlive, true)
  })

  it('reveals every vote and the tally after all living players vote, then eliminates a unique leader', () => {
    const state = createVotingState()
    const werewolf = playerWithRole(state, 'werewolf')
    const target = playerWithRole(state, 'villager')
    const alternative = playerWithRole(state, 'seer')
    const ballots = state.players.map(
      (voter) =>
        [voter.id, voter.id === target.id ? alternative.id : target.id] as const,
    )

    const resolved = submitVotesInOrder(state, ballots)
    const voteRound = resolved.voteHistory[0]

    assert.equal(resolved.phase, 'night')
    assert.equal(resolved.round, state.round + 1)
    assert.equal(voteRound.revealed, true)
    if (!voteRound.revealed) {
      assert.fail('Vote round should be revealed after all votes are submitted.')
    }
    assert.deepEqual(voteRound.votes, ballots.map((ballot, index) => ({
      id: `voting-test-round-1-vote-${index + 1}`,
      voterId: ballot[0],
      targetId: ballot[1],
    })))
    assert.deepEqual(voteRound.tally, state.players.map((player) => ({
      targetId: player.id,
      voteCount:
        player.id === target.id
          ? state.players.length - 1
          : player.id === alternative.id
            ? 1
            : 0,
    })))
    assert.equal(voteRound.eliminatedPlayerId, target.id)
    assert.equal(
      resolved.players.find(({ id }) => id === target.id)?.isAlive,
      false,
    )
    assert.equal(
      resolved.players.find(({ id }) => id === werewolf.id)?.isAlive,
      true,
    )
    assert.ok(
      state.players.every(
        (player) => state.players.find(({ id }) => id === player.id)?.isAlive,
      ),
    )

    for (const player of state.players) {
      const view = getPlayerView(resolved, player.id)
      assert.deepEqual(view.voteHistory, [
        {
          round: state.round,
          votes: voteRound.votes,
          tally: voteRound.tally,
          eliminatedPlayerId: target.id,
        },
      ])
    }
  })

  it('treats a tied highest vote as no execution and continues after outcome check', () => {
    const state = createTestGame()
    const livingIds = state.players.slice(0, 4).map(({ id }) => id)
    const voting = createVotingState(state, livingIds)
    const ballots = livingIds.map(
      (voterId, index) =>
        [voterId, livingIds[(index + 1) % livingIds.length]] as const,
    )

    const resolved = submitVotesInOrder(voting, ballots)
    const voteRound = resolved.voteHistory[0]

    assert.equal(resolved.phase, 'night')
    assert.equal(resolved.round, voting.round + 1)
    assert.equal(voteRound.revealed, true)
    if (!voteRound.revealed) {
      assert.fail('Vote round should be revealed after all votes are submitted.')
    }
    assert.ok(voteRound.tally.every(({ voteCount }) => voteCount === 1))
    assert.equal(voteRound.eliminatedPlayerId, null)
    assert.deepEqual(
      resolved.players.map(({ isAlive }) => isAlive),
      voting.players.map(({ isAlive }) => isAlive),
    )
  })

  it('checks victory after execution and finishes for either winning faction', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const villager = playerWithRole(state, 'villager')
    const seer = playerWithRole(state, 'seer')

    const villageVictoryState = createVotingState(state)
    const villageBallots = villageVictoryState.players.map(
      (voter) =>
        [
          voter.id,
          voter.id === werewolf.id ? villager.id : werewolf.id,
        ] as const,
    )
    const villageVictory = submitVotesInOrder(
      villageVictoryState,
      villageBallots,
    )

    assert.equal(villageVictory.phase, 'finished')
    assert.equal(villageVictory.outcome.winner, 'villagers')
    assert.equal(
      villageVictory.voteHistory[0].revealed &&
        villageVictory.voteHistory[0].eliminatedPlayerId,
      werewolf.id,
    )

    const wolfVictoryState = createVotingState(state, [
      werewolf.id,
      villager.id,
      seer.id,
    ])
    const wolfVictory = submitVotesInOrder(wolfVictoryState, [
      [werewolf.id, villager.id],
      [villager.id, seer.id],
      [seer.id, villager.id],
    ])

    assert.equal(wolfVictory.phase, 'finished')
    assert.equal(wolfVictory.outcome.winner, 'werewolves')
    assert.equal(
      wolfVictory.voteHistory[0].revealed &&
        wolfVictory.voteHistory[0].eliminatedPlayerId,
      villager.id,
    )
  })

  it('checks victory after a tied round and does not continue a finished game', () => {
    const state = createTestGame()
    const werewolf = playerWithRole(state, 'werewolf')
    const nonWerewolf = state.players.find(
      (player) => player.role !== 'werewolf',
    )
    assert.ok(nonWerewolf)
    const voting = createVotingState(state, [werewolf.id, nonWerewolf.id])
    const resolved = submitVotesInOrder(voting, [
      [werewolf.id, nonWerewolf.id],
      [nonWerewolf.id, werewolf.id],
    ])

    assert.equal(resolved.phase, 'finished')
    assert.equal(resolved.outcome.winner, 'werewolves')
    assert.equal(resolved.voteHistory[0].revealed, true)
    if (!resolved.voteHistory[0].revealed) {
      assert.fail('Resolved vote round should be revealed.')
    }
    assert.equal(resolved.voteHistory[0].eliminatedPlayerId, null)
    assert.deepEqual(
      resolved.players.map(({ isAlive }) => isAlive),
      voting.players.map(({ isAlive }) => isAlive),
    )
    assert.throws(
      () =>
        submitVote(
          resolved,
          werewolf.id,
          nonWerewolf.id,
        ),
      /only be submitted during the voting phase/,
    )
  })

  it('rejects voting when fewer than two players are alive', () => {
    const state = createVotingState()
    const onlyPlayer = state.players[0]
    const oneAlive: ActiveGameState = {
      ...state,
      players: state.players.map((player) => ({
        ...player,
        isAlive: player.id === onlyPlayer.id,
      })),
    }

    assert.throws(
      () => submitVote(oneAlive, onlyPlayer.id, state.players[1].id),
      /at least two living players/,
    )
  })
})
