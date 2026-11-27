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
 * @typedef { import('./types').DropSkatContext } DropSkatContext
 * @typedef { import('./types').ChooseCardContext } ChooseCardContext
 * @typedef { import('./types').ObserveTrickContext } ObserveTrickContext
 */

/**
 * @template T
 *
 * @typedef { import('./types').StrategyReturnValue<T> } StrategyReturnValue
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
  Grand
} from '../Constants.js';
import { withMemory } from './Util.js';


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
   * @param { EvaluateHandContext } context
   * @param { Card[] } hand
   *
   * @return { StrategyReturnValue<EvaluatedHand> }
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
   * @return { StrategyReturnValue<[ Card, Card ]> }
   */
  dropSkat(context, hand) {

    const {
      value: { suit },
      memory
    } = withMemory(
      this.evaluateHand(context, hand),
      context.memory
    );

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

    return withMemory(/** @type { [ Card, Card ] } */ (skat), memory);
  }

  /**
   * @param { ChooseCardContext } context
   * @param { Card[] } hand
   * @param { Trick } trick
   *
   * @return { StrategyReturnValue<Card> } card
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
   * @return {StrategyReturnValue<void>}
   */
  observeTrick(context, trick) {}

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
