import { calculateResults } from '../src/Results.js';
import {
  AllCards,
  Clubs,
  Spades,
  Hearts,
  Diamonds,
  Grand,
  Null,
  Ramsch,
  Schieberamsch,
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

        for (const { name, modifiers, value } of [
          { name: 'without modifiers', modifiers: NoModifiers, value: 23 },
          { name: 'Hand', modifiers: Hand, value: 35 },
          { name: 'Overt', modifiers: Overt, value: 46 },
          { name: 'Hand and Overt', modifiers: Hand | Overt, value: 59 }
        ]) {

          describe(name, function() {

            it('should award the fixed value for taking no tricks', function() {

              // given
              const state = declarerState(Null, [], modifiers);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', value ] ], [] ]
              });
            });


            it('should lose double the fixed value even for a zero-point trick', function() {

              // given
              const state = declarerState(Null, ZERO_POINT_TRICK, modifiers);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: 1,
                points: [ [], [ [ 'points', -2 * value ] ], [] ]
              });
            });
          });
        }


        describe('overbidding', function() {

          for (const { modifiers, value } of [
            { modifiers: NoModifiers, value: 23 },
            { modifiers: Hand, value: 35 },
            { modifiers: Overt, value: 46 },
            { modifiers: Hand | Overt, value: 59 }
          ]) {

            it(`should allow Null value ${value} at the exact bid boundary`, function() {
              const state = declarerState(Null, [], modifiers);
              state.bidding = { bid: value };

              expect(calculateResults([ 0, 1, 2 ], state).outcome).to.equal(Win);
            });


            it(`should require a settlement choice above Null value ${value}`, function() {
              const state = declarerState(Null, [], modifiers);
              state.bidding = { bid: value + 1 };

              expect(() => calculateResults([ 0, 1, 2 ], state))
                .to.throw('overbid Null requires a Suit/Grand settlement choice');
            });
          }


          /** @type {{ suit: import('../src/types').ColorSuit | import('../src/types').Grand, points: number }[]} */
          const settlements = [
            { suit: Diamonds, points: -126 },
            { suit: Hearts, points: -120 },
            { suit: Spades, points: -132 },
            { suit: Clubs, points: -120 },
            { suit: Grand, points: -144 }
          ];

          for (const { suit, points } of settlements) {

            it(`should settle completed ordinary Null at bid 59 as the chosen ${suit} loss`, function() {
              const state = overbidNullState(NoModifiers, 59, suit);
              const before = JSON.stringify(state);

              expect(calculateResults([ 0, 1, 2 ], state)).to.eql({
                outcome: Loss,
                player: 1,
                settlementSuit: suit,
                points: [ [], [ [ 'points', points ] ], [] ]
              });
              expect(JSON.stringify(state)).to.equal(before);
            });
          }


          it('should reproduce the official Null-at-24 / one-matador Clubs ruling', function() {
            const state = overbidNullState(NoModifiers, 24, Clubs);

            expect(calculateResults([ 0, 1, 2 ], state).points).to.eql([ [], [ [ 'points', -48 ] ], [] ]);
          });


          it('should consider the skat when counting substitute-game matadors', function() {
            const state = overbidNullState(NoModifiers, 24, Clubs);
            const index = state.initialHands[1].indexOf('♦8');
            state.initialHands[1][index] = state.initialHands[0].splice(state.initialHands[0].indexOf('♠J'), 1)[0];
            state.initialHands[0].push('♦8');

            // Clubs Jack in the skat completes two matadors, despite no remaining hand cards.
            state.initialSkat = [ '♣J', '♦7' ];
            state.initialHands[1][state.initialHands[1].indexOf('♣J')] = '♥7';

            expect(calculateResults([ 0, 1, 2 ], state).points).to.eql([ [], [ [ 'points', -72 ] ], [] ]);
          });


          it('should not carry Null Hand/Ouvert levels into the basic substitute game', function() {
            const state = overbidNullState(Hand | Overt, 60, Grand);

            expect(calculateResults([ 0, 1, 2 ], state).points).to.eql([ [], [ [ 'points', -144 ] ], [] ]);
          });

          it('should retain a matador-based substitute value higher than the bid without adding Null Hand', function() {
            const state = overbidNullState(Hand, 36, Diamonds);
            state.initialHands[1] = [ '♣J', '♠J', '♥J', '♦J', '♣A', '♠A', '♥A', '♦A', '♣7', '♠7' ];
            const remaining = AllCards.filter(card => !state.initialHands[1].includes(card) && !state.initialSkat.includes(card));
            state.initialHands[0] = remaining.slice(0, 10);
            state.initialHands[2] = remaining.slice(10);

            expect(calculateResults([ 0, 1, 2 ], state).points).to.eql([ [], [ [ 'points', -108 ] ], [] ]);
          });


          it('should apply house multipliers after substitute-game loss doubling', function() {
            const state = overbidNullState(Bock, 59, Hearts);

            expect(calculateResults([ 0, 1, 2 ], state).points).to.eql([ [], [ [ 'points', -960 ] ], [] ]);
          });


          it('should not let an opponent surrender or stored win rescue the overbid Null', function() {
            const state = overbidNullState(NoModifiers, 59, Hearts);
            state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

            expect(calculateResults([ 0, 1, 2 ], state)).to.include({ outcome: Loss });
          });


          it('should require original holdings when settling an already played overbid Null', function() {
            const state = declarerState(Null, []);
            state.bidding = { bid: 59 };
            state.nullSettlement = Hearts;

            expect(() => calculateResults([ 0, 1, 2 ], state)).to.throw('requires the original declarer cards and skat');
          });
        });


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


      });


      for (const { name, suit, value } of DECLARER_GAMES) {

        describe(name, function() {

          it('should win with 61 points', function() {

            // given
            const state = declarerState(suit, SIXTY_ONE_POINTS);
            const before = JSON.stringify(state);

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Win,
              player: 1,
              points: [ [], [ [ 'points', 2 * value ] ], [] ]
            });
            expect(JSON.stringify(state)).to.equal(before);
          });


          it('should lose with 60 points and double the game value', function() {

            // given
            const state = declarerState(suit, SIXTY_POINTS);

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Loss,
              player: 1,
              points: [ [], [ [ 'points', -4 * value ] ], [] ]
            });
          });


          describe('overbidding', function() {

            for (const { context, cards, outcome } of [
              { context: 'a point win', cards: () => SIXTY_ONE_POINTS, outcome: Win },
              { context: 'a point loss', cards: () => SIXTY_POINTS, outcome: Loss }
            ]) {

              it(`should preserve ${context} when the bid is below the game value`, function() {

                // given
                const state = declarerState(suit, cards());
                state.game.matadors = 2;
                state.bidding = { bid: 2 * value };

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result.outcome).to.equal(outcome);
                expect(result.points).to.eql([ [], [ [ 'points', (outcome === Win ? 3 : -6) * value ] ], [] ]);
              });


              it(`should preserve ${context} at the exact bid boundary`, function() {

                // given
                const state = declarerState(suit, cards());
                state.bidding = { bid: 2 * value };

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result.outcome).to.equal(outcome);
                expect(result.points).to.eql([ [], [ [ 'points', (outcome === Win ? 2 : -4) * value ] ], [] ]);
              });


              it(`should settle an overbid after ${context} at the next base-value multiple`, function() {

                // given
                const state = declarerState(suit, cards());
                state.bidding = { bid: 2 * value + 1 };
                const before = JSON.stringify(state);

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result.outcome).to.equal(Loss);
                expect(result.points).to.eql([ [], [ [ 'points', -6 * value ] ], [] ]);
                expect(JSON.stringify(state)).to.equal(before);
              });
            }


            it('should cover a bid several multiples above the game value', function() {

              // given
              const state = declarerState(suit, SIXTY_ONE_POINTS);
              state.bidding = { bid: 5 * value };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.outcome).to.equal(Loss);
              expect(result.points).to.eql([ [], [ [ 'points', -10 * value ] ], [] ]);
            });


            it('should allow achieved Schneider to cover the bid', function() {

              // given
              const state = declarerState(suit, NINETY_POINTS);
              state.bidding = { bid: 3 * value };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.outcome).to.equal(Win);
              expect(result.points).to.eql([ [], [ [ 'points', 3 * value ] ], [] ]);
            });


            it('should retain a higher played loss value rather than replace it with the bid', function() {

              // given
              const state = declarerState(suit, []);
              state.bidding = { bid: 3 * value };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.points).to.eql([ [], [ [ 'points', -8 * value ] ], [] ]);
            });


            it('should settle an overbid Hand game using the final matador count', function() {

              // given
              // Hand and skat points do not rescue a bid based on more matadors.
              const state = declarerState(suit, FIFTY_NINE_POINTS, Hand, [ '♠J', '♦7' ]);
              state.game.matadors = 1;
              state.bidding = { bid: 3 * value + 1 };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.outcome).to.equal(Loss);
              expect(result.points).to.eql([ [], [ [ 'points', -8 * value ] ], [] ]);
            });


            for (const { modifiers, multiplier } of [
              { modifiers: Contra, multiplier: 2 },
              { modifiers: Re, multiplier: 4 },
              { modifiers: Bock, multiplier: 8 }
            ]) {

              it(`should apply house multiplier ${multiplier} only after overbid settlement`, function() {

                // given
                const state = declarerState(suit, SIXTY_ONE_POINTS, modifiers);
                state.bidding = { bid: 2 * value + 1 };

                // when
                const result = calculateResults([ 0, 1, 2 ], state);

                // then
                expect(result.outcome).to.equal(Loss);
                expect(result.points).to.eql([ [], [ [ 'points', -6 * value * multiplier ] ], [] ]);
              });
            }


            it('should not let an opponent surrender rescue a theoretically impossible bid', function() {

              // given
              const state = unfinishedDeclarerState(suit, ALL_TRICK_CARDS);
              state.bidding = { bid: 4 * value + 1 };
              state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.outcome).to.equal(Loss);
              expect(result.points).to.eql([ [], [ [ 'points', -10 * value ] ], [] ]);
              expect(result.reason).to.eql([ 0, 'give-up' ]);
            });
          });


          describe('matadors', function() {

            for (const matadors of [ 2, 4 ]) {

              describe(`with a matador count of ${matadors}`, function() {

                it('should include the count in a won game’s value', function() {

                  // given
                  const state = declarerState(suit, SIXTY_ONE_POINTS);
                  state.game.matadors = matadors;

                  // when
                  const result = calculateResults([ 0, 1, 2 ], state);

                  // then
                  expect(result).to.eql({
                    outcome: Win,
                    player: 1,
                    points: [ [], [ [ 'points', (matadors + 1) * value ] ], [] ]
                  });
                });


                it('should double the full value of a lost game', function() {

                  // given
                  const state = declarerState(suit, SIXTY_POINTS);
                  state.game.matadors = matadors;

                  // when
                  const result = calculateResults([ 0, 1, 2 ], state);

                  // then
                  expect(result).to.eql({
                    outcome: Loss,
                    player: 1,
                    points: [ [], [ [ 'points', -2 * (matadors + 1) * value ] ], [] ]
                  });
                });
              });
            }


          });


          describe('Hand', function() {

            it('should add one to the game multiplier for a win', function() {

              // given
              const state = declarerState(suit, SIXTY_ONE_POINTS, Hand);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 3 * value ] ], [] ]
              });
            });


            it('should include Hand before doubling a loss', function() {

              // given
              const state = declarerState(suit, SIXTY_POINTS, Hand);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: 1,
                points: [ [], [ [ 'points', -6 * value ] ], [] ]
              });
            });
          });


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


          describe('Overt', function() {

            it('should add Overt to a fulfilled Hand, Schneider and Schwarz announcement', function() {

              // given
              const state = declarerState(suit, ALL_TRICK_CARDS, Hand | Schneider | Schwarz | Overt);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: 1,
                points: [ [], [ [ 'points', 8 * value ] ], [] ]
              });
            });


            it('should double the full Overt value when Schwarz is not achieved', function() {

              // given
              const cards = ALL_TRICK_CARDS.filter(card => !ZERO_POINT_TRICK.includes(card));
              const state = declarerState(suit, cards, Hand | Schneider | Schwarz | Overt);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: 1,
                points: [ [], [ [ 'points', -14 * value ] ], [] ]
              });
            });
          });
        });
      }


      describe('suit game matadors', function() {

        for (const { name, suit, value } of DECLARER_GAMES.filter(game => game.suit !== Grand)) {

          it(`should score a won ${name} Hand game with six matadors`, function() {

            // given
            const state = declarerState(suit, SIXTY_ONE_POINTS, Hand);
            state.game.matadors = 6;

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Win,
              player: 1,
              points: [ [], [ [ 'points', 8 * value ] ], [] ]
            });
          });
        }

      });


      describe('Ramsch', function() {

        it('should penalize the player with the most points', function() {

          // given
          const state = ramschState([ 0, 1, 2, 0, 1, 2, 0, 2, 0, 1 ]);
          const before = JSON.stringify(state);

          // when
          const result = calculateResults([ 0, 1, 2 ], state);

          // then
          expect(result).to.eql({
            outcome: Loss,
            player: null,
            points: [ [ [ 'points', -76 ] ], [], [] ]
          });
          expect(JSON.stringify(state)).to.equal(before);
        });


        it('should include the skat when determining who loses', function() {

          // given
          const state = ramschState([ 0, 0, 1, 1, 0, 2, 2, 2, 0, 1 ], [ '♦A', '♦10' ]);

          // when
          const result = calculateResults([ 0, 1, 2 ], state);

          // then
          expect(result).to.eql({
            outcome: Loss,
            player: null,
            points: [ [], [ [ 'points', -49 ] ], [] ]
          });
        });


        it('should penalize both players tied for the most points', function() {

          // given
          const state = ramschState([ 0, 0, 1, 1, 1, 1, 1, 2, 0, 0 ]);

          // when
          const result = calculateResults([ 0, 1, 2 ], state);

          // then
          expect(result).to.eql({
            outcome: Loss,
            player: null,
            points: [ [ [ 'points', -60 ] ], [ [ 'points', -60 ] ], [] ]
          });
        });


        describe('when a player takes no tricks (Jungfrau)', function() {

          it('should double the loss', function() {

            // given
            const state = ramschState([ 0, 1, 1, 0, 1, 1, 0, 1, 0, 1 ]);

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Loss,
              player: null,
              points: [ [ [ 'points', -152 ] ], [], [] ]
            });
          });


          it('should double both losses when the other players are tied', function() {

            // given
            const state = ramschState([ 0, 0, 1, 1, 1, 1, 1, 1, 0, 0 ]);

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Loss,
              player: null,
              points: [ [ [ 'points', -120 ] ], [ [ 'points', -120 ] ], [] ]
            });
          });


          it('should not treat 120 points without all ten tricks as Durchmarsch', function() {

            // given
            // Player 1 took a zero-point trick; only player 2 took no tricks.
            const state = ramschState([ 0, 0, 0, 0, 0, 0, 0, 1, 0, 0 ]);

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Loss,
              player: null,
              points: [ [ [ 'points', -240 ] ], [], [] ]
            });
          });
        });


        describe('when a player takes all ten tricks (Durchmarsch)', function() {

          for (const player of [ 0, 1, 2 ]) {

            it(`should award player ${player} 120 points without Jungfrau doubling`, function() {

              // given
              const state = ramschState(Array(10).fill(player));

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Win,
                player: null,
                points: [ 0, 1, 2 ].map(seat => seat === player ? [ [ 'points', 120 ] ] : [])
              });
            });
          }
        });
      });


      describe('Schieberamsch', function() {

        for (const { context, passed, multiplier } of [
          { context: 'when nobody passes the skat', passed: [], multiplier: 1 },
          { context: 'when one player passes the skat', passed: [ 1 ], multiplier: 2 },
          { context: 'when two players pass the skat', passed: [ 1, 2 ], multiplier: 4 },
          { context: 'when all three players pass the skat', passed: [ 1, 2, 0 ], multiplier: 8 }
        ]) {

          describe(context, function() {

            /** @return {Partial<import('../src/types').State>} */
            function createState(winners) {
              return {
                ...ramschState(winners),
                game: { suit: Schieberamsch },
                skatExchange: { passed, completed: [ 1, 2, 0 ] }
              };
            }


            it('should apply the pass multiplier to the loss', function() {

              // given
              const state = createState([ 0, 1, 2, 0, 1, 2, 0, 2, 0, 1 ]);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: null,
                points: [ [ [ 'points', -76 * multiplier ] ], [], [] ]
              });
            });


            it('should combine the pass multiplier with Jungfrau doubling', function() {

              // given
              const state = createState([ 0, 1, 1, 0, 1, 1, 0, 1, 0, 1 ]);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: null,
                points: [ [ [ 'points', -152 * multiplier ] ], [], [] ]
              });
            });


            it('should apply both multipliers to tied losses', function() {

              // given
              const state = createState([ 0, 0, 1, 1, 1, 1, 1, 1, 0, 0 ]);

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result).to.eql({
                outcome: Loss,
                player: null,
                points: [ [ [ 'points', -120 * multiplier ] ], [ [ 'points', -120 * multiplier ] ], [] ]
              });
            });


            describe('when a player takes all ten tricks (Durchmarsch)', function() {

              for (const player of [ 0, 1, 2 ]) {

                it(`should apply the pass multiplier to player ${player}’s award`, function() {

                  // given
                  const state = createState(Array(10).fill(player));

                  // when
                  const result = calculateResults([ 0, 1, 2 ], state);

                  // then
                  expect(result).to.eql({
                    outcome: Win,
                    player: null,
                    points: [ 0, 1, 2 ].map(seat => seat === player ? [ [ 'points', 120 * multiplier ] ] : [])
                  });
                });
              }
            });
          });
        }
      });
    });


    describe('surrender', function() {

      describe('Null', function() {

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


      for (const { name, suit, value } of DECLARER_GAMES) {

        describe(name, function() {

          describe('when an opponent surrenders before play is complete', function() {

            it('should award all remaining tricks before the first card is played', function() {

              // given
              const state = unfinishedDeclarerState(suit, ALL_TRICK_CARDS);
              state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.points).to.eql([ [], [ [ 'points', 4 * value ] ], [] ]);
              expect(result).to.include({ player: 1, outcome: Win });
              expect(result.reason).to.eql([ 0, 'give-up' ]);
            });


            it('should include cards already played to the unfinished trick', function() {

              // given
              const state = unfinishedDeclarerState(suit, ALL_TRICK_CARDS);
              state.currentTrick = [ [ 0, state.hands[0].shift() ], [ 1, state.hands[1].shift() ] ];
              state.result = { outcome: Win, reason: [ 2, 'give-up' ] };
              const before = JSON.parse(JSON.stringify(state));

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.points).to.eql([ [], [ [ 'points', 4 * value ] ], [] ]);
              expect(result.reason).to.eql([ 2, 'give-up' ]);
              expect(state).to.eql(before);
            });


            it('should combine completed declarer tricks with the remaining cards', function() {

              // given
              const state = unfinishedDeclarerState(suit, ALL_TRICK_CARDS, 1);
              state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.points).to.eql([ [], [ [ 'points', 4 * value ] ], [] ]);
            });


            it('should award Schneider when settlement brings the declarer to 90 points', function() {

              // given
              const state = unfinishedDeclarerState(suit, NINETY_POINTS);
              state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.points).to.eql([ [], [ [ 'points', 3 * value ] ], [] ]);
            });


            it('should not award Schneider when settlement leaves the declarer at 89 points', function() {

              // given
              const state = unfinishedDeclarerState(suit, EIGHTY_NINE_POINTS);
              state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.points).to.eql([ [], [ [ 'points', 2 * value ] ], [] ]);
            });


            it('should not award Schwarz if an opponent already took a zero-point trick', function() {

              // given
              const cards = ALL_TRICK_CARDS.filter(card => !ZERO_POINT_TRICK.includes(card));
              const state = unfinishedDeclarerState(suit, cards);
              state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

              // when
              const result = calculateResults([ 0, 1, 2 ], state);

              // then
              expect(result.points).to.eql([ [], [ [ 'points', 3 * value ] ], [] ]);
            });
          });


          it('should value a first-trick declarer concession simply, subject to the bid', function() {
            const state = unfinishedDeclarerState(suit, ALL_TRICK_CARDS, 1);
            state.bidding = { bid: 2 * value };
            state.result = { outcome: Loss, reason: [ 1, 'give-up' ] };

            expect(calculateResults([ 0, 1, 2 ], state).points).to.eql([ [], [ [ 'points', -4 * value ] ], [] ]);

            state.bidding.bid = 3 * value + 1;
            expect(calculateResults([ 0, 1, 2 ], state).points).to.eql([ [], [ [ 'points', -8 * value ] ], [] ]);
          });


          it('should honor a declarer surrender despite having enough points to win', function() {

            // given
            const state = declarerState(suit, SIXTY_ONE_POINTS);
            state.result = { outcome: Loss, reason: [ 1, 'give-up' ] };

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Loss,
              player: 1,
              points: [ [], [ [ 'points', -4 * value ] ], [] ],
              reason: [ 1, 'give-up' ]
            });
          });


          it('should honor an opponent surrender despite having too few points to win', function() {

            // given
            const state = declarerState(suit, SIXTY_POINTS);
            state.result = { outcome: Win, reason: [ 0, 'give-up' ] };

            // when
            const result = calculateResults([ 0, 1, 2 ], state);

            // then
            expect(result).to.eql({
              outcome: Win,
              player: 1,
              points: [ [], [ [ 'points', 2 * value ] ], [] ],
              reason: [ 0, 'give-up' ]
            });
          });
        });
      }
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
    game: { suit, modifiers, matadors: 1 },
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


/**
 * Return declarer tricks to the hands to model an unfinished deal.
 *
 * @param {import('../src/types').Suit} suit
 * @param {Card[]} cards
 * @param {number} completedTricks
 * @return {Partial<import('../src/types').State>}
 */
function unfinishedDeclarerState(suit, cards, completedTricks = 0) {
  const state = declarerState(suit, cards);
  const remaining = state.tricksByPlayer[1].splice(completedTricks);
  state.hands = [ [], [], [] ];
  for (const [ player, card ] of remaining.flat()) {
    state.hands[player].push(card);
  }
  state.currentTrick = [];
  state.tricks = state.tricksByPlayer.flat();
  return state;
}

/**
 * Completed Null with retained original holdings for substitute-game scoring.
 *
 * @param {number} modifiers
 * @param {number} bid
 * @param {import('../src/types').ColorSuit | import('../src/types').Grand} suit
 * @return {Partial<import('../src/types').State>}
 */
function overbidNullState(modifiers, bid, suit) {
  const state = declarerState(Null, [], modifiers, [ '♥7', '♦7' ]);
  const hand = /** @type {Card[]} */ ([ '♣J', '♣A', '♣10', '♣K', '♣Q', '♣9', '♣8', '♣7', '♦9', '♦8' ]);
  const remaining = AllCards.filter(card => !hand.includes(card) && !state.skat.includes(card));
  state.initialHands = [ remaining.slice(0, 10), hand, remaining.slice(10) ];
  state.initialSkat = state.skat.slice();
  state.hands = [ [], [], [] ];
  state.bidding = { bid };
  state.nullSettlement = suit;
  return state;
}


/**
 * Build ten tricks from a full deck, assigning each trick to its requested
 * winner. Seat labels are rotated so the cards agree with that winner.
 *
 * @param {number[]} winners
 * @param {import('../src/types').Card[]} skat
 * @return {Partial<import('../src/types').State>}
 */
function ramschState(winners, skat = [ '♦8', '♦7' ]) {
  const cards = AllCards.filter(card => !skat.includes(card));
  const tricksByPlayer = [ [], [], [] ];
  const tricks = winners.map((winner, index) => {
    const trick = /** @type {import('../src/types').Trick} */ (
      cards.slice(index * 3, index * 3 + 3).map((card, player) => [ player, card ])
    );
    const originalWinner = getTrickWinner(trick, Ramsch);
    const rotated = /** @type {import('../src/types').Trick} */ (
      trick.map(([ player, card ]) => [ (player + winner - originalWinner + 3) % 3, card ])
    );

    tricksByPlayer[winner].push(rotated);
    return rotated;
  });

  return {
    game: { suit: Ramsch },
    skat,
    tricks,
    tricksByPlayer
  };
}
