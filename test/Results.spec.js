import { calculateResults } from '../src/Results.js';
import {
  AllCards,
  Clubs,
  Spades,
  Hearts,
  Diamonds,
  Grand,
  Null,
  Hand,
  Overt,
  Schneider,
  Schwarz,
  Contra,
  Re,
  Bock,
  NoModifiers,
  Loss,
  Win
} from '../src/Constants.js';
import { getTrickWinner } from '../src/Util.js';

import { expect } from './chai.js';


/** @type {{name: string, suit: import('../src/types').Suit, value: number}[]} */
const DECLARER_GAMES = [
  { name: 'Grand', suit: Grand, value: 24 },
  { name: 'Clubs', suit: Clubs, value: 12 },
  { name: 'Spades', suit: Spades, value: 11 },
  { name: 'Hearts', suit: Hearts, value: 10 },
  { name: 'Diamonds', suit: Diamonds, value: 9 }
];


describe('Results', function() {

  describe('#calculateResults', function() {

    it('should exist', function() {
      expect(calculateResults).to.exist;
    });


    describe('should calculate result', function() {

      describe('Null', function() {


        describe('doubling modifiers', function() {

          for (const { name, modifiers, multiplier } of [
            { name: 'Contra', modifiers: Contra, multiplier: 2 },
            { name: 'Re', modifiers: Re, multiplier: 4 },
            { name: 'Bock', modifiers: Bock, multiplier: 8 }
          ]) {

            describe(name, function() {

              it('should multiply a win by the announced factor', function() {

                // given
                const state = declarerState(Null, [], modifiers);

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result).to.eql({
                  outcome: Win,
                  player: 1,
                  points: [ [], [ [ 'points', 23 * multiplier ] ], [] ]
                });
              });


              it('should multiply the doubled loss by the announced factor', function() {

                // given
                const state = declarerState(Null, ZERO_POINT_TRICK, modifiers);

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result).to.eql({
                  outcome: Loss,
                  player: 1,
                  points: [ [], [ [ 'points', -46 * multiplier ] ], [] ]
                });
              });
            });
          }


          it('should combine Re with the Hand and Overt fixed value', function() {

            // given
            const state = declarerState(Null, [], Hand | Overt | Re);

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Win,
              player: 1,
              points: [ [], [ [ 'points', 236 ] ], [] ]
            });
          });
        });


        describe('surrender', function() {

          it('should preserve a declarer surrender as a loss', function() {

            // given
            const state = declarerState(Null, []);
            state.result = { outcome: Loss, reason: [ 1, 'give-up' ] };

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Loss,
              player: 1,
              points: [ [], [ [ 'points', -46 ] ], [] ],
              reason: [ 1, 'give-up' ]
            });
          });


          it('should preserve an opponent surrender as a win', function() {

            // given
            const state = declarerState(Null, []);
            state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Win,
              player: 1,
              points: [ [], [ [ 'points', 23 ] ], [] ],
              reason: [ 0, 'give-up' ]
            });
          });
        });
      });


      for (const { name, suit, value } of DECLARER_GAMES) {

        describe(name, function() {


          describe('doubling modifiers', function() {

            for (const { name, modifiers, multiplier } of [
              { name: 'Contra', modifiers: Contra, multiplier: 2 },
              { name: 'Re', modifiers: Re, multiplier: 4 },
              { name: 'Bock', modifiers: Bock, multiplier: 8 }
            ]) {

              describe(name, function() {

                it('should multiply a win by the announced factor', function() {

                  // given
                  const state = declarerState(suit, SIXTY_ONE_POINTS, modifiers);

                  // when
                  const result = calculateResults([ 0, 1, 2 ], state);

                  // then
                  expect(result).to.eql({
                    outcome: Win,
                    player: 1,
                    points: [ [], [ [ 'points', 2 * value * multiplier ] ], [] ]
                  });
                });


                it('should multiply the doubled loss by the announced factor', function() {

                  // given
                  const state = declarerState(suit, SIXTY_POINTS, modifiers);

                  // when
                  const result = calculateResults([ 0, 1, 2 ], state);

                  // then
                  expect(result).to.eql({
                    outcome: Loss,
                    player: 1,
                    points: [ [], [ [ 'points', -4 * value * multiplier ] ], [] ]
                  });
                });
              });
            }


            it('should combine Re with the Hand game value', function() {

              // given
              const state = declarerState(suit, SIXTY_ONE_POINTS, Hand | Re);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 12 * value ] ], [] ]
              });
            });
          });


          describe('skat points', function() {

            it('should count the skat when deciding whether the declarer won', function() {

              // given
              const state = declarerState(suit, FIFTY_NINE_POINTS, NoModifiers, [ '♠J', '♦7' ]);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 2 * value ] ], [] ]
              });
            });


            it('should count the skat when determining Schneider', function() {

              // given
              const state = declarerState(suit, EIGHTY_NINE_POINTS, NoModifiers, [ '♥J', '♦7' ]);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 3 * value ] ], [] ]
              });
            });
          });


          describe('Schneider', function() {

            it('should add Schneider when the declarer has exactly 90 points', function() {

              // given
              const state = declarerState(suit, NINETY_POINTS);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 3 * value ] ], [] ]
              });
            });


            it('should not add Schneider for an 89-point win', function() {

              // given
              const state = declarerState(suit, EIGHTY_NINE_POINTS);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 2 * value ] ], [] ]
              });
            });


            it('should add Schneider when the declarer loses with exactly 30 points', function() {

              // given
              const state = declarerState(suit, THIRTY_POINTS);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: 1,
                points: [ [], [ [ 'points', -6 * value ] ], [] ]
              });
            });


            it('should not add Schneider for a 31-point loss', function() {

              // given
              const state = declarerState(suit, THIRTY_ONE_POINTS);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: 1,
                points: [ [], [ [ 'points', -4 * value ] ], [] ]
              });
            });


            describe('when announced', function() {

              it('should fulfill the announcement at exactly 90 points', function() {

                // given
                const state = declarerState(suit, NINETY_POINTS, Hand | Schneider);

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result).to.eql({
                  outcome: Win,
                  player: 1,
                  points: [ [], [ [ 'points', 5 * value ] ], [] ]
                });
              });


              it('should lose an unfulfilled announcement despite taking 89 points', function() {

                // given
                const state = declarerState(suit, EIGHTY_NINE_POINTS, Hand | Schneider);

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result).to.eql({
                  outcome: Loss,
                  player: 1,
                  points: [ [], [ [ 'points', -8 * value ] ], [] ]
                });
              });
            });
          });


          describe('Schwarz', function() {

            it('should add both Schneider and Schwarz for taking all ten tricks', function() {

              // given
              const state = declarerState(suit, ALL_TRICK_CARDS);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 4 * value ] ], [] ]
              });
            });


            it('should add both Schneider and Schwarz to a loss with no tricks', function() {

              // given
              const state = declarerState(suit, []);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: 1,
                points: [ [], [ [ 'points', -8 * value ] ], [] ]
              });
            });


            it('should not award Schwarz if an opponent took a zero-point trick', function() {

              // given
              const cards = ALL_TRICK_CARDS.filter(card => !ZERO_POINT_TRICK.includes(card));
              const state = declarerState(suit, cards);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 3 * value ] ], [] ]
              });
            });


            describe('when announced', function() {

              it('should include both announcements and achieved levels for all ten tricks', function() {

                // given
                const state = declarerState(suit, ALL_TRICK_CARDS, Hand | Schneider | Schwarz);

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result).to.eql({
                  outcome: Win,
                  player: 1,
                  points: [ [], [ [ 'points', 7 * value ] ], [] ]
                });
              });


              it('should lose with 120 points if an opponent took a zero-point trick', function() {

                // given
                const cards = ALL_TRICK_CARDS.filter(card => !ZERO_POINT_TRICK.includes(card));
                const state = declarerState(suit, cards, Hand | Schneider | Schwarz);

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result).to.eql({
                  outcome: Loss,
                  player: 1,
                  points: [ [], [ [ 'points', -12 * value ] ], [] ]
                });
              });
            });
          });


        });
      }

      it('Ramsch / lost');
    });


    describe('should handle give up', function() {

      describe('Grand', function() {

        it('should score surrender by the declarer');


        it('should score surrender by an opponent');
      });
    });

  });

});


/** @typedef {import('../src/types').Card} Card */
/** @typedef {import('../src/types').Trick} Trick */

/** @type {Card[]} */
const DEFAULT_SKAT = [ '♦8', '♦7' ];

/** @type {Card[]} */
const ZERO_POINT_TRICK = [ '♣7', '♠7', '♥7' ];

/** @type {Card[]} */
const SIXTY_ONE_POINTS = [ '♣A', '♠A', '♥A', '♦A', '♣10', '♣K', '♣Q', '♣7', '♠7' ];

/** @type {Card[]} */
const SIXTY_POINTS = [ '♣A', '♠A', '♥A', '♦A', '♣10', '♣K', '♣J', '♣7', '♠7' ];

/** @type {Card[]} */
const FIFTY_NINE_POINTS = [ '♣A', '♠A', '♥A', '♦A', '♣10', '♣Q', '♣J', '♣7', '♠7' ];

/** @type {Card[]} */
const NINETY_POINTS = [
  '♣A', '♠A', '♥A', '♦A', '♣10', '♠10', '♥10', '♦10', '♣K', '♣J', '♣7', '♠7'
];

/** @type {Card[]} */
const EIGHTY_NINE_POINTS = [
  '♣A', '♠A', '♥A', '♦A', '♣10', '♠10', '♥10', '♦10', '♣Q', '♣J', '♣7', '♠7'
];

/** @type {Card[]} */
const THIRTY_POINTS = [ '♣A', '♣10', '♣K', '♣Q', '♣J', '♣7' ];

/** @type {Card[]} */
const THIRTY_ONE_POINTS = [ '♣A', '♠A', '♣K', '♣Q', '♣J', '♣7' ];

const ALL_TRICK_CARDS = AllCards.filter(card => !DEFAULT_SKAT.includes(card));


/**
 * Distribute a full deck into ten tricks with the requested cards won by player 1.
 *
 * @param {import('../src/types').Suit} suit
 * @param {Card[]} cards
 * @param {number} modifiers
 * @param {Card[]} skat
 * @return {Partial<import('../src/types').State>}
 */
function declarerState(suit, cards, modifiers = NoModifiers, skat = DEFAULT_SKAT) {
  const remaining = AllCards.filter(card => !cards.includes(card) && !skat.includes(card));
  const tricksByPlayer = [ wonTricks(remaining, 0), wonTricks(cards, 1), [] ];

  return {
    game: { suit, modifiers, jacks: 1 },
    player: 1,
    skat: skat.slice(),
    tricksByPlayer,
    tricks: tricksByPlayer.flat()
  };

  /** @return {Trick[]} */
  function wonTricks(cards, winner) {

    /** @type {Trick[]} */
    const tricks = [];

    for (let index = 0; index < cards.length; index += 3) {
      const trick = /** @type {Trick} */ (
        cards.slice(index, index + 3).map((card, player) => [ player, card ])
      );
      const originalWinner = getTrickWinner(trick, suit);
      tricks.push(trick.map(([ player, card ]) => [ (player + winner - originalWinner + 3) % 3, card ]));
    }

    return tricks;
  }
}
