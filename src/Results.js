import {
  Null,
  Ramsch,
  Schieberamsch,
  Grand,
  Hand,
  Schwarz,
  Schneider,
  Overt,
  Win,
  Loss,
  Contra,
  Re,
  Bock,
  Clubs,
  Spades,
  Hearts,
  Diamonds
} from './Constants.js';

import {
  getCardValue,
  getTrickWinner,
  getMatadorsModifier
} from './Util.js';

/**
 * @typedef { import('./types').Player } Player
 * @typedef { import('./types').Card } Card
 * @typedef { import('./types').State } State
 * @typedef { import('./types').Result } Result
 * @typedef { import('./types').Trick } Trick
 */

/**
 * Sum value of cards.
 *
 * @param {number} sum
 * @param {Card} card
 *
 * @return {number}
 */
function sumCards(sum, card) {
  return sum + getCardValue(card);
}

/**
 * Sum value of tricks.
 *
 * @param {Trick[]} tricks
 *
 * @return {number}
 */
function sumTricks(tricks) {
  return tricks.flat().map(t => t[1]).reduce(sumCards, 0);
}

/**
 * Calculate a Ramsch result.
 *
 * @param {Player[]} players
 * @param {Partial<State>} state
 *
 * @return {Result}
 */
function calculateRamschResults(players, state) {

  const {
    tricksByPlayer,
    result
  } = state;

  const durchmarsch = players.find(player => tricksByPlayer[player].length === 10);
  const passMultiplier = 2 ** (state.skatExchange ? state.skatExchange.passed.length : 0);

  if (durchmarsch !== undefined) {
    return {
      ...result,
      outcome: Win,
      player: null,
      points: players.map(player => player === durchmarsch ? [ [ 'points', 120 * passMultiplier ] ] : [])
    };
  }

  const trickPoints = tricksByPlayer.map(sumTricks);
  const lastTrick = state.tricks[state.tricks.length - 1];
  const skatRecipient = getTrickWinner(lastTrick, state.game.suit);

  trickPoints[skatRecipient] += state.skat.reduce(sumCards, 0);

  const max = Math.max(...trickPoints);
  const losers = players.filter(player => trickPoints[player] === max);

  const jungfrauenMultiplier = 2 ** players.filter(player => tricksByPlayer[player].length === 0).length;
  const multiplier = passMultiplier * jungfrauenMultiplier;

  return {
    ...result,
    outcome: Loss,
    player: null,
    points: players.map(p => losers.includes(p) ? [ [ 'points', -max * multiplier ] ] : [])
  };
}

/**
 * Calculate a Null result.
 *
 * @param {Player[]} players
 * @param {Partial<State>} state
 *
 * @return {Result}
 */
function calculateNullResults(players, state) {

  const {
    game,
    player,
    tricksByPlayer
  } = state;

  const {
    modifiers
  } = game;

  let {
    result = {}
  } = state;

  const outcome = result.outcome || (tricksByPlayer[player].length === 0 ? Win : Loss);

  const basePoints = getNullValue(modifiers);

  if ((state.bidding?.bid || 0) > basePoints) {
    const suit = state.nullSettlement;

    if (![ Clubs, Spades, Hearts, Diamonds, Grand ].includes(suit)) {
      throw new Error('overbid Null requires a Suit/Grand settlement choice');
    }

    // ISkO 3.6.2, official decision collection, inquiries 1–5:
    // the Null declaration is irrevocable and already lost. The declarer
    // chooses a basic Suit/Grand loss, not another Null variant.
    const cards = state.initialHands && state.initialSkat
      ? [ ...state.initialHands[player], ...state.initialSkat ]
      : (state.tricks?.length || 0) === 0 && state.hands?.[player]?.length === 10
        ? [ ...state.hands[player], ...state.skat ]
        : null;

    if (!cards) {
      throw new Error('overbid Null settlement requires the original declarer cards and skat');
    }

    const baseValue = SUIT_VALUES[suit];
    const value = Math.max(
      baseValue * (getMatadorsModifier(cards, suit) + 1),
      Math.ceil(state.bidding.bid / baseValue) * baseValue
    );
    const points = -2 * value *
      ((modifiers & Contra) === Contra ? 2 : 1) *
      ((modifiers & Re) === Re ? 2 : 1) *
      ((modifiers & Bock) === Bock ? 2 : 1);

    return {
      ...result,
      outcome: Loss,
      player,
      settlementSuit: suit,
      points: players.map(p => p === player ? [ [ 'points', points ] ] : [])
    };
  }

  const points = (
    (basePoints) *
    (outcome === Win && 1 || -2) *
    ((modifiers & Contra) === Contra ? 2 : 1) *
    ((modifiers & Re) === Re ? 2 : 1) *
    ((modifiers & Bock) === Bock ? 2 : 1)
  );

  return {
    ...result,
    outcome,
    player,
    points: players.map(p => p === player ? [ [ 'points', points ] ] : [])
  };
}

/**
 * Fixed Null value before loss doubling or house multipliers (ISkO 2.4.2).
 *
 * @param {number} modifiers
 * @return {number}
 */
export function getNullValue(modifiers) {
  return {
    [ 0 ]: 23,
    [ Hand ]: 35,
    [ Overt ]: 46,
    [ Hand | Overt ]: 59
  }[modifiers & (Hand | Overt)];
}

const SUIT_VALUES = {
  [ Clubs ]: 12,
  [ Spades ]: 11,
  [ Hearts ]: 10,
  [ Diamonds ]: 9,
  [ Grand ]: 24
};

/**
 * Calculate a suit (or Grand) result
 *
 * @param {Player[]} players
 * @param {Partial<State>} state
 *
 * @return {Result}
 */
function calculateSuitResults(players, state) {

  const {
    game,
    player,
    tricksByPlayer
  } = state;

  const {
    suit,
    modifiers,
    matadors
  } = game;

  let {
    result = {}
  } = state;

  const playerTricks = tricksByPlayer[player];
  const opponentGaveUp = result.reason?.[1] === 'give-up' && result.reason[0] !== player;
  const remainingCards = opponentGaveUp ? [
    ...(state.hands || []).flat(),
    ...(state.currentTrick || []).map(play => play[1])
  ] : [];
  const trickCount = playerTricks.length + remainingCards.length / 3;
  const tricksValue = sumTricks(playerTricks) +
    remainingCards.reduce(sumCards, 0) +
    state.skat.reduce(sumCards, 0);

  const playedOutcome = result.outcome || (
    modifiers & Schwarz && trickCount !== 10 ? Loss : (
      modifiers & Schneider && tricksValue < 90 ? Loss : (
        tricksValue <= 60 ? Loss : Win
      )
    )
  );

  // ISkO 4.4.1, official decision collection, inquiry 2: immediate
  // concession (or after the first trick) loses simply, not Schwarz.
  const earlyConcession = result.reason?.[0] === player &&
    result.reason[1] === 'give-up' && state.hands?.[player]?.length >= 9;
  const schwarz = earlyConcession ? modifiers & Schwarz : trickCount === 0 || trickCount === 10;
  const schneider = earlyConcession ? modifiers & Schneider : tricksValue <= 30 || tricksValue >= 90;
  const basePoints = SUIT_VALUES[suit];
  const gameModifier = (
    matadors +
    1 +
    (modifiers & Hand ? 1 : 0) +
    (modifiers & Overt ? 1 : 0) +
    (modifiers & Schneider ? 1 : 0) +
    (modifiers & Schwarz ? 1 : 0) +
    (schwarz ? 1 : 0) +
    (schneider ? 1 : 0)
  );

  // ISkO 3.6.1 and 3.6.3: an overbid loses at a multiple of the
  // declared game's base value covering the bid, before loss doubling.
  const bid = state.bidding?.bid || 0;
  const gameValue = basePoints * gameModifier;
  const outcome = gameValue < bid ? Loss : playedOutcome;
  const settlementValue = Math.max(gameValue, Math.ceil(bid / basePoints) * basePoints);

  const points = (
    settlementValue *
    (outcome === Win ? 1 : -2) *
    ((modifiers & Contra) === Contra ? 2 : 1) *
    ((modifiers & Re) === Re ? 2 : 1) *
    ((modifiers & Bock) === Bock ? 2 : 1)
  );

  return {
    ...result,
    outcome,
    player,
    points: players.map(p => p === player ? [ [ 'points', points ] ] : [])
  };
}

/**
 * Calculate results based on game state.
 *
 * @param {Player[]} players
 * @param {Partial<State>} state
 *
 * @return {Result}
 */
export function calculateResults(players, state) {

  const suit = state.game.suit;

  if (suit === Ramsch || suit === Schieberamsch) {
    return calculateRamschResults(players, state);
  }

  if (suit === Null) {
    return calculateNullResults(players, state);
  }

  return calculateSuitResults(players, state);
}
