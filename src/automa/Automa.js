/**
 * @typedef { import('../types').Player } Player
 * @typedef { import('../types').GameStep } GameStep
 * @typedef { import('../types').Trick } Trick
 *
 * @typedef { import('../Game').default } Game
 *
 * @typedef { import('./types').Memory } Memory
 * @typedef { import('./types').Strategy } Strategy
 */

/* eslint "no-constant-condition": Off */

import {
  Hand
} from '../Constants.js';

import DefaultStrategy from './DefaultStrategy.js';

import { withMemory } from './Util.js';

const BIDS = [ 18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 46, 48, 50 ];


/**
 * @constructor
 *
 * @param { Strategy } [strategy]
 * @param { Memory } [memory]
 */
export default function Automa(
    strategy = DefaultStrategy.instance(),
    memory = {}
) {

  let pickedSkat = false;

  /**
   * @param { Game } game
   * @param { GameStep } step
   * @param { Player } player
   * @param { ...unknown } args
   *
   * @return { [ GameStep, ...unknown[] ] } next step
   */
  this.next = (game, step, player, ...args) => {

    switch (step) {
    case 'ask-declare': {

      const {
        value: result,
        memory: newMemory
      } = withMemory(
        strategy.evaluateHand({
          memory,
          player,
          phase: 'declare',
          bid: game.state.bidding && game.state.bidding.bid || null,
          pickedSkat
        }, game.state.hands[player]),
        memory
      );

      memory = newMemory;

      if (result.modifiers & Hand || pickedSkat) {
        return [ 'declare', {
          suit: result.suit,
          modifiers: result.modifiers & ~Hand
        } ];
      }

      pickedSkat = true;

      return [ 'pick-skat' ];
    }

    case 'ask-skat': {

      const hand = game.state.hands[player];

      const {
        value: skat,
        memory: newMemory
      } = withMemory(
        strategy.dropSkat({
          memory,
          player,
          phase: 'discard',
          bid: game.state.bidding && game.state.bidding.bid || null,
          pickedSkat
        }, hand),
        memory
      );

      memory = newMemory;

      return [ 'put-skat', skat ];
    }

    case 'ask-card': {

      const {
        suit,
        modifiers
      } = game.state.game;

      const currentTrick = game.state.currentTrick;
      const hand = game.state.hands[player];

      const {
        value: card,
        memory: newMemory
      } = withMemory(
        strategy.chooseCard(
          {
            memory,
            game: {
              suit,
              modifiers,
              player: game.state.player
            },
            player
          },
          hand,
          currentTrick
        ),
        memory
      );

      memory = newMemory;

      return [ 'play-card', card ];
    }

    case 'ask-ack': {
      const bid = game.state.bidding.bid;

      const {
        value: {
          value
        },
        memory: newMemory
      } = withMemory(
        strategy.evaluateHand({
          memory,
          player,
          phase: 'ack',
          bid,
          pickedSkat
        }, game.state.hands[player]),
        memory
      );

      memory = newMemory;

      if (value >= bid) {
        return [ 'ack' ];
      }

      return [ 'pass' ];
    }

    case 'ask-bid': {
      const bid = game.state.bidding.bid || 17;

      const {
        value: {
          value
        },
        memory: newMemory
      } = withMemory(
        strategy.evaluateHand({
          memory,
          player,
          phase: 'bid',
          bid: game.state.bidding.bid || null,
          pickedSkat
        }, game.state.hands[player]),
        memory
      );

      memory = newMemory;

      const nextBid = increaseBid(bid, BIDS);

      if (value >= nextBid) {
        return [ 'bid', nextBid ];
      }

      return [ 'pass' ];
    }
    }
  };

  /**
   * Notify this bot once per completed trick, before requesting its next action.
   * The host must also deliver the final trick before handling game end.
   *
   * @param {Game} game
   * @param {Player} player Bot seat, not the player who completed the trick.
   * @param {Trick} trick
   */
  this.observeTrick = function(game, player, trick) {
    const { suit, modifiers } = game.state.game;

    const result = withMemory(strategy.observeTrick({
      player,
      memory,
      game: {
        suit,
        modifiers,
        player: game.state.player
      }
    }, trick), memory);

    memory = result.memory;
  };

  this.reset = function() {
    memory = {};
    pickedSkat = false;
  };

}



// helpers ////////////

/**
 * @param {number} bid
 * @param {number[]} bids
 *
 * @return {number}
 */
function increaseBid(bid, bids) {
  return bids.find(b => b > bid) || (bid + 5);
}
