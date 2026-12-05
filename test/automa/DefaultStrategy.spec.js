import { expect } from '../chai.js';

import {
  AllCards,
  Automa,
  Clubs,
  DefaultStrategy,
  Game,
  Hand,
  NoModifiers,
  Null,
  Schieberamsch
} from '../../src/index.js';


describe('default strategy', function() {

  describe('hand evaluation', function() {

    let strategy, hand, contexts;

    beforeEach(function() {
      strategy = new DefaultStrategy();
      hand = [ '♣7', '♥A' ];
      contexts = [];
      strategy.evaluateHand = (context, cards) => {
        contexts.push(context);
        expect(cards).to.equal(hand);
        return { suit: Clubs, modifiers: NoModifiers, value: 24 };
      };
    });


    describe('bidding', function() {

      it('should evaluate the current hand before raising the bid', function() {

        // given
        const bid = 18;

        // when
        const decision = strategy.chooseBid({ player: 0, phase: 'bid', bid }, hand);

        // then
        expect(decision).to.eql([ 'bid', 20 ]);
        expect(contexts).to.eql([ { player: 0, phase: 'bid', bid } ]);
      });


      it('should evaluate the hand before offering the opening bid', function() {

        // given
        const bid = null;

        // when
        const decision = strategy.chooseBid({ player: 0, phase: 'bid', bid }, hand);

        // then
        expect(decision).to.eql([ 'bid', 18 ]);
        expect(contexts).to.eql([ { player: 0, phase: 'bid', bid: null } ]);
      });


      for (const [ bid, next ] of [ [ 44, 45 ], [ 50, 54 ], [ 55, 59 ], [ 216, 240 ], [ 240, 264 ] ]) {

        it(`should offer the next game value after <${bid}>`, function() {

          // given
          strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 264 });

          // then
          expect(strategy.chooseBid({ player: 0, phase: 'bid', bid }, hand)).to.eql([ 'bid', next ]);
        });
      }


      it('should pass when the next valid bid exceeds the hand evaluation', function() {

        // given
        strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 52 });

        // then
        expect(strategy.chooseBid({ player: 0, phase: 'bid', bid: 50 }, hand)).to.eql([ 'pass' ]);
      });


      it('should pass after the maximum game value', function() {

        // given
        strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 1000 });

        // then
        expect(strategy.chooseBid({ player: 0, phase: 'bid', bid: 264 }, hand)).to.eql([ 'pass' ]);
      });
    });


    describe('acknowledgement', function() {

      it('should evaluate the current hand before following a bid', function() {

        // given
        const bid = 18;

        // when
        const decision = strategy.acknowledgeBid({ player: 0, phase: 'ack', bid }, hand);

        // then
        expect(decision).to.eql([ 'ack' ]);
        expect(contexts).to.eql([ { player: 0, phase: 'ack', bid } ]);
      });
    });


    describe('discarding', function() {

      it('should evaluate the current hand before selecting discards', function() {

        // given
        hand = [ '♦7', '♦8', '♣A' ];
        const context = discardContext();

        // when
        const cards = strategy.dropSkat(context, hand);

        // then
        expect(cards).to.have.members([ '♦7', '♦8' ]);
        expect(contexts).to.eql([ context ]);
      });
    });
  });


  describe('pickup decisions', function() {

    describe('declarer game', function() {

      it('should choose Hand through pickup rather than declaration', function() {

        // given
        const game = new Game();
        const strategy = new DefaultStrategy();
        const phases = [];
        strategy.evaluateHand = (context) => {
          phases.push(context.phase);
          return { suit: Null, modifiers: Hand, value: 35 };
        };
        const bot = new Automa({ player: 0, strategy });
        game.next('start');
        game.next('pass', 2);
        game.next('bid', 0, 35);
        game.next('pass', 1);

        // when
        const [ action ] = bot.next(game, 'ask-pick-skat');
        game.next(action, 0);
        const [ declaration, value ] = bot.next(game, 'ask-declare');
        game.next(declaration, 0, value);

        // then
        expect(action).to.equal('pass-skat');
        expect(value).to.eql({ suit: Null, modifiers: 0 });
        expect(game.state.game.modifiers).to.equal(Hand);
        expect(phases).to.eql([ 'pickup', 'declare' ]);
      });
    });


    describe('Schieberamsch', function() {

      it('should pick up the skat without evaluating a declarer game', function() {

        // given
        const strategy = new DefaultStrategy();
        strategy.evaluateHand = () => {
          throw new Error('Schieberamsch is already declared');
        };
        const bot = new Automa({ player: 1, strategy });
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('pass', 1);
        const declaration = game.next('declare', null, { suit: Schieberamsch });

        // when
        const [ pickup ] = bot.next(game, declaration.request[0]);
        const picked = game.next(pickup, 1);

        // then
        expect(pickup).to.equal('pick-skat');
        expect(picked.request).to.eql([ 'ask-skat', 1 ]);
        expect(game.state.hands[1]).to.have.length(12);
      });
    });
  });


  describe('declaration decisions', function() {

    it('should declare after the engine accepts pickup and discard', function() {

      // given
      const game = new Game();
      const strategy = new DefaultStrategy();
      strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 24 });
      const bot = new Automa({ player: 0, strategy });
      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);
      const [ pickup ] = bot.next(game, 'ask-pick-skat');

      // when
      game.next(pickup, 0);
      const [ discard, cards ] = bot.next(game, 'ask-skat');
      game.next(discard, 0, cards);

      // then
      expect(bot.next(game, 'ask-declare')).to.eql([
        'declare', { suit: Clubs, modifiers: NoModifiers }
      ]);
      expect(game.state.game.modifiers & Hand).to.equal(0);
    });
  });


  describe('discard selection', function() {

    describe('suit games', function() {

      it('should discard distinct cards without changing the hand', function() {

        // given
        const strategy = new DefaultStrategy();
        const random = Math.random;
        const hand = /** @type {import('../../src/types').Card[]} */ ([ '♦7', '♦8', '♣A' ]);
        strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 24 });
        Math.random = () => 0;

        try {

          // when
          const discarded = strategy.dropSkat(discardContext(), hand);

          // then
          expect(discarded).to.eql([ '♦7', '♦8' ]);
          expect(hand).to.eql([ '♦7', '♦8', '♣A' ]);
        } finally {
          Math.random = random;
        }
      });


      it('should discard two cards even when only one non-trump is available', function() {

        // given
        const strategy = new DefaultStrategy();
        const hand = /** @type {import('../../src/types').Card[]} */ ([
          '♣J', '♠J', '♥J', '♦J', '♣A', '♣10', '♣K', '♣Q', '♣9', '♣8', '♣7', '♦7'
        ]);

        // when
        const skat = strategy.dropSkat(discardContext(), hand);

        // then
        expect(skat).to.have.length(2);
        expect(new Set(skat).size).to.equal(2);
        expect(skat).to.include('♦7');
        expect(skat.every(card => hand.includes(card))).to.be.true;
        expect(hand).to.have.length(12);
      });
    });


    describe('Null', function() {

      it('should discard two cards even without two point cards', function() {

        // given
        const strategy = new DefaultStrategy();
        const hand = /** @type {import('../../src/types').Card[]} */ ([
          '♣7', '♣8', '♣9', '♠7', '♠8', '♠9', '♥7', '♥8', '♥9', '♦7', '♦8', '♦9'
        ]);

        // when
        const skat = strategy.dropSkat(discardContext(), hand);

        // then
        expect(skat).to.have.length(2);
        expect(new Set(skat).size).to.equal(2);
        expect(skat.every(card => hand.includes(card))).to.be.true;
        expect(hand).to.have.length(12);
      });
    });


    describe('Schieberamsch', function() {

      it('should exclude jacks without evaluating a declarer game', function() {

        // given
        const strategy = new DefaultStrategy();
        strategy.evaluateHand = () => {
          throw new Error('Schieberamsch is already declared');
        };
        const bot = new Automa({ player: 1, strategy });
        const game = new Game();
        game.next('start');
        game.state.hands = [ AllCards.slice(10, 20), AllCards.slice(0, 10), AllCards.slice(20, 30) ];
        game.state.skat = AllCards.slice(30);
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('pass', 1);
        game.next('declare', null, { suit: Schieberamsch });
        game.next('pick-skat', 1);

        // when
        const [ discard, cards ] = bot.next(game, 'ask-skat');
        const { request } = game.next(discard, 1, cards);

        // then
        expect(request).to.eql([ 'ask-pick-skat', 2 ]);
        expect(game.state.hands[1]).to.have.length(10);
        expect(game.state.skat).to.have.length(2);
        expect(game.state.skat.every(card => !card.endsWith('J'))).to.be.true;
      });
    });
  });


  describe('card selection', function() {

    it('should follow suit when only one card is legal', function() {

      // given
      const strategy = new DefaultStrategy();
      const hand = /** @type {import('../../src/types').Card[]} */ ([ '♣7', '♥A' ]);
      const trick = /** @type {import('../../src/types').Trick} */ ([ [ 1, '♣A' ] ]);

      // when
      const card = strategy.chooseCard({
        player: 0,
        game: { suit: Clubs, modifiers: Hand, player: 0 }
      }, hand, trick);

      // then
      expect(card).to.equal('♣7');
    });
  });
});


/** @return {import('../../src/automa/types').DropSkatContext} */
function discardContext() {
  return {
    player: 0,
    phase: 'discard',
    bid: 18,
    game: { suit: null, modifiers: 0, player: 0 }
  };
}
