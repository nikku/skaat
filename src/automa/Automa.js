/**
 * @typedef { import('../types').Player } Player
 * @typedef { import('../types').GameStep } GameStep
 * @typedef { import('../types').Trick } Trick
 *
 * @typedef { import('../Game').default } Game
 *
 * @typedef { import('./types').Strategy } Strategy
 * @typedef { import('./types').BidObservation } BidObservation
 */

import DefaultStrategy from './DefaultStrategy.js';

import { Hand } from '../Constants.js';

/**
 * @constructor
 *
 * @param { Strategy } [strategy]
 */
export default function Automa(strategy = DefaultStrategy.instance()) {

  /**
   * @param { Game } game
   * @param { GameStep } step
   * @param { Player } player
   * @return { [ GameStep, ...unknown[] ] } next step
   */
  this.next = (game, step, player) => {

    switch (step) {
    case 'ask-declare': {
      const pickedSkat = !(game.state.game.modifiers & Hand);

      return strategy.chooseDeclaration({
        player,
        phase: 'declare',
        bid: game.state.bidding && game.state.bidding.bid || null,
        pickedSkat,
        ...(pickedSkat ? { skat: game.state.skat } : {})
      }, game.state.hands[player]);
    }

    case 'ask-skat': {

      const hand = game.state.hands[player];

      const skat = strategy.dropSkat({
        player,
        phase: 'discard',
        bid: game.state.bidding && game.state.bidding.bid || null
      }, hand);

      return [ 'put-skat', skat ];
    }

    case 'ask-card': {

      const {
        suit,
        modifiers
      } = game.state.game;

      const currentTrick = game.state.currentTrick;
      const hand = game.state.hands[player];

      const card = strategy.chooseCard(
        {
          game: {
            suit,
            modifiers,
            player: game.state.player
          },
          player,
          ...(player === game.state.player && !(modifiers & Hand) ? { skat: game.state.skat } : {})
        },
        hand,
        currentTrick
      );

      return [ 'play-card', card ];
    }

    case 'ask-ack': {
      const bid = game.state.bidding.bid;

      return strategy.acknowledgeBid({
        player,
        phase: 'ack',
        bid
      }, game.state.hands[player]);
    }

    case 'ask-bid': {
      return strategy.chooseBid({
        player,
        phase: 'bid',
        bid: game.state.bidding.bid || null
      }, game.state.hands[player]);
    }
    }
  };

  /**
   * Notify this bot of an accepted auction action.
   *
   * @param {Player} player Observing bot's seat.
   * @param {BidObservation} observation Accepted public action and its actor.
   */
  this.observeBid = function(player, observation) {
    strategy.observeBid({ player }, observation);
  };

  /**
   * Notify this bot of the accepted declaration before card play.
   *
   * @param {Game} game
   * @param {Player} player Observing bot's seat.
   */
  this.observeDeclaration = function(game, player) {
    const { suit, modifiers } = game.state.game;

    strategy.observeDeclaration({ player }, {
      player: game.state.player,
      suit,
      modifiers
    });
  };

  /**
   * Notify this bot of a completed trick, including the final trick.
   *
   * @param {Game} game
   * @param {Player} player Bot seat, not the player who completed the trick.
   * @param {Trick} trick
   */
  this.observeTrick = function(game, player, trick) {
    const { suit, modifiers } = game.state.game;

    strategy.observeTrick({
      player,
      game: {
        suit,
        modifiers,
        player: game.state.player
      }
    }, trick);
  };

  this.reset = function() {
    strategy.reset();
  };

}
