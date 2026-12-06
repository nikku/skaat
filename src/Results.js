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
 * @typedef { import('./types').DeclaredGame } DeclaredGame
 * @typedef { import('./types').State } State
 * @typedef { import('./types').Player } Player
 * @typedef { import('./types').Card } Card
 * @typedef { import('./types').Result } Result
 * @typedef { import('./types').Trick } Trick
 * @typedef { import('./types').Suit } Suit
 */

const GAME_VALUES = {
  [ Clubs ]: 12,
  [ Spades ]: 11,
  [ Hearts ]: 10,
  [ Diamonds ]: 9,
  [ Grand ]: 24
};

const NULL_VALUES = {
  [ 0 ]: 23,
  [ Hand ]: 35,
  [ Overt ]: 46,
  [ Hand | Overt ]: 59
};

/**
 * Whether the bid exceeds the declared Null game's fixed value.
 *
 * @param {Partial<DeclaredGame>} game
 * @param {number} bid
 *
 * @return {boolean}
 */
export function isNullOverbid(game, bid = 0) {
  if (game?.suit !== Null) {
    return false;
  }

  return bid > getNullValue(game);
}

/**
 * @param {Partial<DeclaredGame>} game
 * @return {number}
 */
function getNullValue(game) {
  return NULL_VALUES[game.modifiers & (Hand | Overt)];
}

/**
 * Cheapest permitted Suit/Grand value, before loss doubling and multipliers.
 *
 * @param {Card[]} cards
 * @param {number} bid
 * @return {number}
 */
function getDefaultLossValue(cards, bid) {
  if (cards.length !== 12 || new Set(cards).size !== 12) {
    throw new Error('overbid Null requires all declarer cards and the skat');
  }

  const values = Object.entries(GAME_VALUES).map(([ suit, baseValue ]) => {
    const matadors = getMatadorsModifier(cards, /** @type {Suit} */ (suit));
    const bidMultiplier = Math.ceil(bid / baseValue);
    return baseValue * Math.max(matadors + 1, bidMultiplier);
  });

  return Math.min(...values);
}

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

  const {
    result = {}
  } = state;

  const outcome = result.outcome || (tricksByPlayer[player].length === 0 ? Win : Loss);
  const overbid = result.reason?.[1] === 'overbid';
  const gameValue = overbid
    ? getDefaultLossValue([ ...state.hands[player], ...state.skat ], state.bidding.bid)
    : getNullValue(game);

  const points = (
    gameValue *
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

  const basePoints = GAME_VALUES[suit];
  const gameModifier = (
    matadors +
    1 +
    (modifiers & Hand ? 1 : 0) +
    (modifiers & Overt ? 1 : 0) +
    (modifiers & Schneider ? 1 : 0) +
    (modifiers & Schwarz ? 1 : 0) +
    (trickCount === 0 || trickCount === 10 ? 1 : 0) +
    (tricksValue <= 30 || tricksValue >= 90 ? 1 : 0)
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
