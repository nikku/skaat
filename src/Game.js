/* global console */

import {
  AllSuits,
  ColorSuits,
  Grand,
  Null,
  Ramsch,
  Schieberamsch,
  Hand,
  Schwarz,
  Schneider,
  Win,
  Loss
} from './Constants.js';

import {
  isValidTrickCard,
  getTrickWinner,
  getMatadorsModifier,
  dealCards
} from './Util.js';

import {
  calculateResults,
  getNullValue
} from './Results.js';


import StateMachine from './StateMachine.js';
import createObservations from './Observations.js';

/**
 * @typedef { import('./types').Card } Card
 * @typedef { import('./types').State } State
 * @typedef { import('./types').Result } Result
 * @typedef { import('./types').Player } Player
 * @typedef { import('./types').Suit } Suit
 *
 * @typedef { import('./types').GameStep } GameStep
 *
 * @typedef { {
 *   state: Partial<State>,
 *   initialStep: GameStep,
 *   expectedActor: Player
 * } } GameInit
 */

/**
 * @constructor
 * @param { { verbose?: boolean } } [options]
 * @param {GameInit} [init]
 */
export default function Game(options, init) {

  const verbose = options && options.verbose || false;

  const players = [ 0, 1, 2 ];

  let state = init && init.state || {};

  const stateMachine = new StateMachine({
    steps: [
      [ 'initial', 'start', () => {
        return 'deal';
      } ],

      [ 'deal', () => {
        const [
          hands,
          skat
        ] = dealCards();

        state = {
          ...state,
          initialHands: hands.map(h => h.slice()),
          initialSkat: skat.slice(),
          hands,
          skat
        };

        return 'dealt';
      } ],

      [ 'dealt', () => {
        return 'bidding-start';
      } ],

      [ 'bidding-start', () => {

        const participants = players.slice();

        const bidder = participants[2];

        state = {
          ...state,
          bidding: {
            bidder,
            acknowledger: participants[1],
            participants,
            leader: null,
            bid: null
          }
        };

        return [ 'ask-bid', bidder ];
      } ],

      [ 'ask-bid', 'bid', (
          /** @type {Player} */ player,
          /** @type {number} */ playerBid
      ) => {

        const {
          bidding
        } = state;

        const {
          bid,
          acknowledger
        } = bidding;

        if (Math.floor(playerBid) !== playerBid) {
          throw new Error(`expected integral bid, found ${playerBid}`);
        }

        const minBid = (bid ? bid : 18);

        if (playerBid < minBid) {
          throw new Error(`expected bid >= ${minBid}, found ${playerBid}`);
        }

        if (acknowledger) {
          state = {
            ...state,
            bidding: {
              ...bidding,
              leader: player,
              bid: playerBid
            }
          };

          return [ 'ask-ack', acknowledger ];
        } else {
          state = {
            ...state,
            bidding: {
              leader: player,
              bid: playerBid
            }
          };

          return 'bidding-completed';
        }
      } ],

      [ 'ask-bid', 'pass', (/** @type {Player} */ player) => {

        const {
          bidding
        } = state;

        const {
          bid,
          leader
        } = bidding;

        const participants = bidding.participants.filter(p => p !== player);

        // everyone passed _or_
        // last player remaining is leader
        if (
          (participants.length === 0) ||
          (participants.length === 1 && leader)
        ) {
          state = {
            ...state,
            bidding: {
              leader,
              bid
            }
          };

          return 'bidding-completed';
        }

        // player(s) remaining, swap bidder / acknowledger

        const bidder = participants[0];
        const acknowledger = participants.find(p => p !== bidder);

        state = {
          ...state,
          bidding: {
            ...bidding,
            participants,
            bidder,
            acknowledger
          }
        };

        return [ 'ask-bid', bidder ];
      } ],

      [ 'ask-ack', 'ack', (/** @type {Player} */ player) => {

        const {
          bidding
        } = state;

        const {
          bidder
        } = bidding;

        state = {
          ...state,
          bidding: {
            ...bidding,
            leader: player
          }
        };

        return [ 'ask-bid', bidder ];
      } ],

      [ 'ask-ack', 'pass', (/** @type {Player} */ player) => {

        const {
          bidding
        } = state;

        const {
          bid,
          leader
        } = bidding;

        const participants = bidding.participants.filter(p => p !== player);

        // bidder wins
        if (participants.length === 1) {
          state = {
            ...state,
            bidding: {
              leader,
              bid
            }
          };

          return 'bidding-completed';
        }

        const bidder = participants[0];
        const acknowledger = bidding.bidder;

        state = {
          ...state,
          bidding: {
            ...bidding,
            participants,
            bidder,
            acknowledger
          }
        };

        return [ 'ask-bid', bidder ];
      } ],

      [ 'bidding-completed', () => {

        const {
          bidding
        } = state;

        const {
          leader
        } = bidding;

        state = {
          ...state,
          game: {
            modifiers: leader === null ? 0 : Hand
          },
          player: leader
        };

        return [ leader === null ? 'ask-declare' : 'ask-pick-skat', leader ];
      } ],

      [ 'ask-pick-skat', 'pick-skat', pickupSkat ],

      [ 'ask-pick-skat', 'give-up', concedeBeforePlay ],

      [ 'ask-pick-skat', 'pass-skat', (/** @type {Player} */ player) => {
        if (state.game.suit === Schieberamsch) {
          state = {
            ...state,
            skatExchange: {
              ...state.skatExchange,
              passed: [ ...state.skatExchange.passed, player ]
            }
          };
        }

        return completeSkat(player);
      } ],

      [ 'ask-skat', 'put-skat', (
          /** @type {Player} */ player,
          /** @type {Card[]} */ skat,
      ) => {

        if (skat.length !== 2) {
          throw new Error('must put two cards to skat');
        }
        if (skat[0] === skat[1]) {
          throw new Error('must put two distinct cards to skat');
        }

        const hand = state.hands[player];
        if (skat.some(card => !hand.includes(card))) {
          throw new Error('cannot drop what is not on your hand');
        }
        if (state.game.suit === Schieberamsch && skat.some(card => card.endsWith('J'))) {
          throw new Error('cannot discard jacks during skat exchange');
        }

        const hands = state.hands.slice();
        hands[player] = hand.filter(card => !skat.includes(card));

        state = { ...state, hands, skat: skat.slice() };

        return completeSkat(player);
      } ],

      [ 'ask-declare', 'give-up', concedeBeforePlay ],

      [ 'ask-declare', 'declare', declareGame ],

      [ 'ask-loss-game', 'give-up', (
          /** @type {Player} */ player,
          /** @type {{ suit: import('./types').ColorSuit | import('./types').Grand }} */ settlement
      ) => {
        if (![ ...ColorSuits, Grand ].includes(settlement?.suit)) {
          throw new Error('overbid Null requires a Suit/Grand settlement choice');
        }

        state = {
          ...state,
          nullSettlement: settlement.suit
        };

        return 'game-finish';
      } ],

      [ 'declared', () => {
        return 'game-start';
      } ],

      [ 'game-start', () => {

        state = {
          ...state,
          tricksByPlayer: players.map(p => []),
          currentTrick: [],
          lastTrick: null,
          tricks: []
        };

        if (state.game.suit === Null && (state.bidding?.bid || 0) > getNullValue(state.game.modifiers)) {
          return [ 'ask-loss-game', state.player ];
        }

        return [ 'ask-card', players[1] ];
      } ],

      [ 'ask-card', 'play-card', (
          /** @type { Player } */ player,
          /** @type { Card } */ card
      ) => {

        const suit = state.game.suit;

        const hand = state.hands[player];

        if (!hand.includes(card)) {
          throw new Error(`card <${card}> not in <${player}> hand`);
        }

        if (!isValidTrickCard(card, state.currentTrick, hand, suit)) {
          throw new Error(`invalid card <${card}> in current trick`);
        }

        // remove card from hand
        const hands = state.hands.map((hand, p) => {
          if (player !== player) {
            return hand;
          } else {
            return hand.filter(c => c !== card);
          }
        });

        state = {
          ...state,
          hands,
          currentTrick: [ ...state.currentTrick, [ player, card ] ]
        };

        if (state.currentTrick.length === 3) {
          return 'trick-complete';
        }

        return [ 'ask-card', getNextPlayer(players, player) ];
      } ],

      [ 'trick-complete', () => {

        const {
          currentTrick,
          player
        } = state;

        const {
          suit
        } = state.game;

        const winner = getTrickWinner(currentTrick, state.game.suit);

        const tricks = [ ...state.tricks, currentTrick ];
        const tricksByPlayer = state.tricksByPlayer.map((tricks, player) => {

          if (player !== winner) {
            return tricks;
          } else {
            return [ ...tricks, currentTrick ];
          }
        });

        state = {
          ...state,
          tricks,
          tricksByPlayer,
          currentTrick: [],
          lastTrick: currentTrick
        };

        // Null player took trick
        if (suit === Null && player === winner) {
          return 'game-finish';
        }

        if (tricks.length === 10) {
          return 'game-finish';
        }

        return [ 'ask-card', winner ];
      } ],

      [ 'ask-card', 'give-up', (/** @type {Player} */ player) => {

        const {
          player: _player,
          game: {
            suit
          }
        } = state;

        if (suit === Ramsch || suit === Schieberamsch) {
          throw new Error('cannot give up a game of Ramsch or Schieberamsch');
        }

        state = {
          ...state,
          result: {
            player: _player,
            outcome: player === _player ? Loss : Win,
            reason: [ player, 'give-up' ]
          }
        };

        return 'game-finish';
      } ],

      [ 'game-finish', () => {

        state = {
          ...state,
          result: calculateResults(players, state)
        };

        verbose && console.log('GAME game-finish', state.player, state.result, state.result.points);

        return 'end';
      } ],

      [ 'end' ]
    ],
    verbose
  });


  // API ///////////////////////

  /**
   * @param {Player} player
   * @param {{ suit: Suit, modifiers?: number }} declaration
   * @return {string | [string, Player | null]}
   */
  function declareGame(player, declaration) {
    const { game, hands, skat } = state;
    const { suit } = declaration;

    if (!AllSuits.includes(suit)) {
      throw new Error(`unknown suit <${suit}>`);
    }

    if (suit === Ramsch || suit === Schieberamsch) {
      if (player !== null) {
        throw new Error(`${suit === Ramsch ? 'Ramsch' : 'Schieberamsch'} requires an all-pass auction`);
      }

      if (declaration.modifiers) {
        throw new Error(`illegal modifiers for suit <${suit}>`);
      }

      state = {
        ...state,
        player: null,
        game: { suit, modifiers: 0 },
        ...(suit === Schieberamsch ? { skatExchange: { passed: [], completed: [] } } : {})
      };

      return suit === Schieberamsch ? [ 'ask-pick-skat', players[1] ] : 'declared';
    }

    if (player === null) {
      throw new Error('declaration requires a player');
    }

    let declarationModifiers = declaration.modifiers || 0;

    if (declarationModifiers & Hand) {
      throw new Error('cannot declare Hand');
    }

    if (suit === Null) {
      if (declarationModifiers & Schneider) {
        throw new Error('illegal modifier <Schneider> for suit <Null>');
      }

      if (declarationModifiers & Schwarz) {
        throw new Error('illegal modifier <Schwarz> for suit <Null>');
      }
    }

    const gameModifiers = game.modifiers || 0;

    // Announced win levels require a Hand game (ISkO 3.5.5).
    if ((declarationModifiers & (Schneider | Schwarz)) && !(gameModifiers & Hand)) {
      throw new Error('announcing Schneider or Schwarz requires Hand');
    }

    // Schwarz implies Schneider
    if (declarationModifiers & Schwarz) {
      declarationModifiers = declarationModifiers | Schneider;
    }

    const matadorsModifier = suit !== Null ? {
      matadors: getMatadorsModifier([ ...hands[player], ...skat ], suit)
    } : {};

    state = {
      ...state,
      game: {
        ...game,
        ...matadorsModifier,
        modifiers: declarationModifiers | gameModifiers,
        suit
      }
    };

    return 'declared';
  }

  /**
   * Declare and concede in one action (ISkO 3.5.1, 3.5.6 and 4.4.1).
   * A concession still needs a game: it cannot erase the bid or matadors.
   *
   * @param {Player} player
   * @param {{ suit: Suit, modifiers?: number }} declaration
   * @return {string | [string, Player | null]}
   */
  function concedeBeforePlay(player, declaration) {
    if (player === null || state.game.suit === Schieberamsch) {
      throw new Error('cannot give up a game without a declarer');
    }
    if (!declaration) {
      throw new Error('give-up before play requires a game for loss valuation');
    }

    declareGame(player, declaration);
    state = {
      ...state,
      tricksByPlayer: players.map(() => []),
      tricks: [],
      currentTrick: [],
      lastTrick: null
    };

    if (state.game.suit === Null && (state.bidding?.bid || 0) > getNullValue(state.game.modifiers)) {
      return [ 'ask-loss-game', player ];
    }

    state = {
      ...state,
      result: { outcome: Loss, reason: [ player, 'give-up' ] }
    };

    return 'game-finish';
  }

  /**
   * @param {Player} player
   * @return {[string, Player]}
   */
  function pickupSkat(player) {
    const { game, skat } = state;
    const hands = state.hands.slice();
    hands[player] = hands[player].concat(skat);

    state = {
      ...state,
      hands,
      game: state.game.suit === Schieberamsch ? game : { ...game, modifiers: game.modifiers & ~Hand }
    };

    return [ 'ask-skat', player ];
  }

  /**
   * @param {Player} player
   * @return {string | [string, Player | null]}
   */
  function completeSkat(player) {
    if (state.game.suit !== Schieberamsch) {
      return [ 'ask-declare', player ];
    }

    const completed = [ ...state.skatExchange.completed, player ];

    state = {
      ...state,
      skatExchange: { ...state.skatExchange, completed }
    };

    return completed.length === players.length
      ? 'declared' : [ 'ask-pick-skat', getNextPlayer(players, player) ];
  }

  /**
   * @param { [ step: GameStep ] | [ step: GameStep, player: Player | null, ...unknown[] ] } args
   *
   * @return {import('./types').Transition}
   */
  this.next = function(...args) {
    const before = state;

    // @ts-ignore-error
    const request = stateMachine.next(...args);

    const [ step, actor ] = request;

    verbose && console.log(`req ${step} <${ typeof actor !== 'undefined' ? actor : 'null'}>`);

    const [ action, player = null, ...params ] = args;
    return {
      request,
      observations: createObservations(players, action, player, params, before, state)
    };
  };

  // expose state //////////////

  /**
   * Authoritative controller state, not a player view.
   *
   * @type { Partial<State> }
   */
  this.state = state;

  Object.defineProperty(this, 'state', {
    get: () => state
  });

  // API ////////////////////////

  /**
   * Return the game result after it completed.
   *
   * @return {Partial<Result>}
   */
  this.getResult = function() {
    return state.result;
  };
}


/**
 * @param {Player[]} players
 * @param {Player} player
 *
 * @return {Player} player
 */
function getNextPlayer(players, player) {
  return (player + 1) % players.length;
}
