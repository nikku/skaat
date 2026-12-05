/* eslint "no-constant-condition": Off */

/**
 * @typedef { import('../types').Card } Card
 * @typedef { import('../types').Trick } Trick
 *
 * @typedef { import('./types').Strategy } Strategy
 *
 * @typedef { import('./types').EvaluatedHand } EvaluatedHand
 *
 * @typedef { import('./types').EvaluateHandContext } EvaluateHandContext
 * @typedef { import('./types').ChooseBidContext } ChooseBidContext
 * @typedef { import('./types').AcknowledgeBidContext } AcknowledgeBidContext
 * @typedef { import('./types').ChooseDeclarationContext } ChooseDeclarationContext
 * @typedef { import('./types').BidDecision } BidDecision
 * @typedef { import('./types').AcknowledgeDecision } AcknowledgeDecision
 * @typedef { import('./types').DeclarationDecision } DeclarationDecision
 * @typedef { import('./types').DropSkatContext } DropSkatContext
 * @typedef { import('./types').ChooseCardContext } ChooseCardContext
 * @typedef { import('./types').ObserveTrickContext } ObserveTrickContext
 * @typedef { import('./types').ObserveBidContext } ObserveBidContext
 * @typedef { import('./types').BidObservation } BidObservation
 * @typedef { import('./types').ObserveDeclarationContext } ObserveDeclarationContext
 * @typedef { import('./types').DeclarationObservation } DeclarationObservation
 */

import {
  cardComponents,
  TRUMP_ORDER,
  isValidTrickCard
} from '../Util.js';

import {
  ColorSuits,
  Hand,
  Null,
  NoModifiers,
  CardValues,
  Spades,
  Clubs,
  Hearts,
  Diamonds,
  Grand,
  Schieberamsch
} from '../Constants.js';

const BIDS = [ 18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 46, 48, 50 ];

/**
 * @type { Record<import('../types').Picture, number> }
 */
const NULL_GAME_CARD_VALUES = {
  'A': -2,
  'K': -2,
  'Q': -2,
  'J': 0,
  '10': 0,
  '9': 1,
  '8': 1,
  '7': 2
};

/**
 * @type { Record<import('../types').Picture, number> }
 */
const COLOR_GAME_CARD_VALUES = {
  'A': 5,
  '10': 3,
  'K': 2,
  'Q': 2,
  'J': 7,
  '9': 1,
  '8': 1,
  '7': 1
};


/**
 * @implements Strategy
 */
export default class DefaultStrategy {

  /**
   * Choose the favorable settlement explicitly permitted by the official
   * decision collection for ISkO 3.6.2. Values come from the engine.
   *
   * @param {import('./types').ChooseLossGameContext} context
   * @return {import('./types').LossGameDecision}
   */
  chooseLossGame(context) {
    const choice = context.choices.reduce((best, choice) => choice.points > best.points ? choice : best);
    return [ 'give-up', { suit: choice.suit } ];
  }

  /**
   * @param {ChooseBidContext} context
   * @param {Card[]} hand
   * @return {BidDecision}
   */
  chooseBid(context, hand) {
    const evaluation = this.evaluateHand(context, hand);
    const bid = context.bid || 17;
    const nextBid = BIDS.find(value => value > bid) || (bid + 5);

    return evaluation.value >= nextBid ? [ 'bid', nextBid ] : [ 'pass' ];
  }

  /**
   * @param {AcknowledgeBidContext} context
   * @param {Card[]} hand
   * @return {AcknowledgeDecision}
   */
  acknowledgeBid(context, hand) {
    const evaluation = this.evaluateHand(context, hand);

    return evaluation.value >= context.bid ? [ 'ack' ] : [ 'pass' ];
  }

  /**
   * @param {ChooseDeclarationContext} context
   * @param {Card[]} hand
   * @return {DeclarationDecision}
   */
  chooseDeclaration(context, hand) {
    const evaluation = this.evaluateHand(context, hand);

    return [ 'declare', { suit: evaluation.suit, modifiers: evaluation.modifiers & ~Hand } ];
  }

  /**
   * `Hand` requests playing without picking up the skat.
   *
   * @param { EvaluateHandContext } context
   * @param { Card[] } hand
   *
   * @return { EvaluatedHand }
   */
  evaluateHand(context, hand) {

    const nullValue = hand.reduce((sum, card) => {
      const [ _, picture ] = cardComponents(card);

      return sum + /** @type { number } */ (NULL_GAME_CARD_VALUES[picture]);
    }, 0);

    // let's play Null
    if (nullValue > 3) {
      return {
        modifiers: nullValue > 6 ? Hand : NoModifiers,
        suit: Null,
        value: nullValue > 6 ? 35 : 23
      };
    }

    const trumps = ColorSuits.map(suit => {

      const cards = hand.filter(card => TRUMP_ORDER[suit][card]);
      const cardsValue = cards.reduce((sum, card) => {

        const [ _, picture ] = cardComponents(card);

        return sum + /** @type { number } */ (COLOR_GAME_CARD_VALUES[picture]);
      }, 0);

      return {
        suit,
        cards,
        cardsValue
      };
    });

    const sortedTrumps = trumps.sort((a, b) => b.cards.length - a.cards.length);

    const {
      suit,
      cards,
      cardsValue
    } = sortedTrumps[0];

    // won't play shaky games
    if (cards.length < 5 || cardsValue < 12) {
      return {
        modifiers: NoModifiers,
        value: -1,
        suit: suit
      };
    }

    return {
      modifiers: NoModifiers,
      suit,
      value: {
        [ Grand ]: 48,
        [ Spades ]: 22,
        [ Clubs ]: 24,
        [ Hearts ]: 20,
        [ Diamonds ]: 18
      }[suit]
    };

  }

  /**
   * @param { DropSkatContext } context
   * @param { Card[] } hand
   *
   * @return { [ Card, Card ] }
   */
  dropSkat(context, hand) {

    const { suit } = context.game.suit === Schieberamsch ? context.game : this.evaluateHand(context, hand);

    if (suit === Schieberamsch) {
      hand = hand.filter(card => !card.endsWith('J'));
    }

    const skat = [];

    const trumps = TRUMP_ORDER[suit];

    while (skat.length < 2) {

      // Prefer non-trumps, and point cards in Null, but always drop two cards.
      const candidates = hand.filter(card =>
        !trumps[card] && (suit !== Null || CardValues[card])
      );
      const card = randomElement(candidates.length ? candidates : hand);

      hand = hand.filter(c => c !== card);
      skat.push(card);
    }

    return /** @type { [ Card, Card ] } */ (skat);
  }

  /**
   * @param {import('./types').ChooseSkatContext} context
   * @param {Card[]} hand
   * @return {import('./types').SkatDecision}
   */
  chooseSkat(context, hand) {

    if (context.game.suit === Schieberamsch) {
      return [ 'pick-skat' ];
    }

    const passSkat = this.evaluateHand(context, hand).modifiers & Hand;

    return passSkat ? [ 'pass-skat' ] : [ 'pick-skat' ];
  }

  /**
   * @param { ChooseCardContext } context
   * @param { Card[] } hand
   * @param { Trick } trick
   *
   * @return { Card } card
   */
  chooseCard(context, hand, trick) {

    const {
      game: {
        suit
      }
    } = context;

    while (true) {
      const card = randomElement(hand);

      if (isValidTrickCard(card, trick, hand, suit)) {
        return card;
      }
    }
  }

  /**
   * @param {ObserveTrickContext} context
   * @param {Trick} trick
   */
  observeTrick(context, trick) {}

  /**
   * @param {ObserveBidContext} context
   * @param {BidObservation} observation
   */
  observeBid(context, observation) {}

  /**
   * @param {ObserveDeclarationContext} context
   * @param {DeclarationObservation} observation
   */
  observeDeclaration(context, observation) {}

  /** Clear per-game state; preserve learned state across games. */
  reset() {}

  static instance() {
    return new DefaultStrategy();
  }

}


// helpers

/**
 * @template T
 *
 * @param {T[]} arr
 *
 * @return {T}
 */
function randomElement(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
