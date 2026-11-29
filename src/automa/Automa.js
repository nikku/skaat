/**
 * @typedef { import('../types').Player } Player
 * @typedef { import('../types').GameStep } GameStep
 *
 * @typedef { import('../Game').default } Game
 *
 * @typedef { import('./types').Strategy } Strategy
 */

import DefaultStrategy from './DefaultStrategy.js';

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
    case 'ask-pick-skat': {
      return strategy.chooseSkat({
        ...skatContext(game, player),
        phase: 'pickup'
      }, game.state.hands[player]);
    }

    case 'ask-declare': {
      return strategy.chooseDeclaration({
        ...skatContext(game, player),
        phase: 'declare'
      }, game.state.hands[player]);
    }

    case 'ask-skat': {

      const hand = game.state.hands[player];

      const skat = strategy.dropSkat({
        ...skatContext(game, player),
        phase: 'discard'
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
          player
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
   * Deliver a core observation addressed to this player.
   *
   * @param {import('../types').Observation} observation
   * @param {Player} player Observing player.
   */
  this.observe = function(observation, player) {
    switch (observation.type) {
    case 'bid':
    case 'ack':
    case 'pass':
      strategy.observeBid({ player }, {
        player: observation.actor,
        action: observation.type,
        bid: observation.bid
      });
      break;

    case 'pick-skat':
    case 'pass-skat':
    case 'put-skat':
      if (strategy.observeSkat) {
        strategy.observeSkat({ player }, {
          player: observation.actor,
          action: observation.type,
          ...(observation.cards ? { cards: observation.cards } : {})
        });
      }
      break;

    case 'declare': {
      strategy.observeDeclaration({ player }, {
        ...observation.game
      });
      break;
    }

    case 'trick-complete': {
      strategy.observeTrick({ player, game: observation.game }, observation.trick);
      break;
    }
    }
  };

  this.reset = function() {
    strategy.reset();
  };

}

/**
 * @param {Game} game
 * @param {Player} player
 * @return {Omit<import('./types').ChooseSkatContext, 'phase'>}
 */
function skatContext(game, player) {
  const { suit, modifiers } = game.state.game;

  return {
    player,
    bid: game.state.bidding && game.state.bidding.bid || null,
    game: {
      suit: suit || null,
      modifiers,
      player: game.state.player
    }
  };
}
