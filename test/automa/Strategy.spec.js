import { expect } from '../chai.js';

import {
  Automa,
  Clubs,
  DefaultStrategy,
  Game,
  Hand,
  NoModifiers,
  Null,
  Overt,
  Ramsch,
  Schieberamsch,
  AllCards,
  isValidTrickCard
} from '../../src/index.js';


describe('bot strategies', function() {

  describe('Schieberamsch', function() {

    it('should handle offered skat through generic pickup, discard and observation hooks', function() {

      // given
      const events = [ [], [], [] ];
      const offers = [];
      const discards = [];
      class Strategy extends DefaultStrategy {
        chooseSkat(context, hand) {
          offers.push({ context, hand: hand.slice() });
          return context.player === 2
            ? /** @type {['pass-skat']} */ ([ 'pass-skat' ]) : super.chooseSkat(context, hand);
        }

        dropSkat(context, hand) {
          const cards = super.dropSkat(context, hand);
          discards.push({ context, cards });
          return cards;
        }

        observeSkat(context, observation) {
          events[context.player].push(observation);
        }
      }
      const game = new Game();
      const bots = [ 0, 1, 2 ].map(() => new Automa(new Strategy()));

      // when
      game.next('start');
      game.next('pass', 2);
      game.next('pass', 0);
      game.next('pass', 1);
      let next = act(game, bots, 'declare', null, { suit: Schieberamsch });

      while (next[0] !== 'ask-card') {
        const [ step, player ] = next;
        const [ action, ...args ] = bots[player].next(game, step, player);
        const incoming = game.state.skat.slice();
        next = act(game, bots, action, player, ...args);

        for (const seat of [ 0, 1, 2 ]) {
          const observation = events[seat][events[seat].length - 1];

          if (seat === player && action !== 'pass-skat') {
            expect(observation.cards).to.eql(action === 'pick-skat' ? incoming : game.state.skat);
          } else {
            expect(observation).not.to.have.property('cards');
          }
        }
      }

      // then
      expect(offers.map(offer => offer.context.player)).to.eql([ 1, 2, 0 ]);
      expect(offers.every(offer => offer.hand.length === 10)).to.be.true;
      expect(offers.every(offer => offer.context.game.suit === Schieberamsch &&
      offer.context.game.player === null && offer.context.game.modifiers === 0)).to.be.true;
      expect(discards).to.have.length(2);
      expect(discards.every(discard => discard.cards.every(card => !card.endsWith('J')))).to.be.true;
      expect(discards.map(discard => discard.context)).to.eql([ 1, 0 ].map(player => ({
        player, phase: 'discard', bid: null, game: { suit: Schieberamsch, modifiers: 0, player: null }
      })));
      expect(game.state.skatExchange).to.eql({ passed: [ 2 ], completed: [ 1, 2, 0 ] });

      for (const observations of events) {
        expect(observations.map(({ player, action }) => ({ player, action }))).to.eql([
          { player: 1, action: 'pick-skat' },
          { player: 1, action: 'put-skat' },
          { player: 2, action: 'pass-skat' },
          { player: 0, action: 'pick-skat' },
          { player: 0, action: 'put-skat' }
        ]);
      }
    });


    it('should pick up the skat for an already declared Schieberamsch', function() {

      // given
      const strategy = new DefaultStrategy();
      strategy.evaluateHand = () => {
        throw new Error('Schieberamsch is already declared');
      };
      const bot = new Automa(strategy);
      const game = new Game();
      game.next('start');
      game.next('pass', 2);
      game.next('pass', 0);
      game.next('pass', 1);
      const declaration = game.next('declare', null, { suit: Schieberamsch });

      // when
      const [ pickup ] = bot.next(game, ...declaration.request);
      const picked = game.next(pickup, 1);

      // then
      expect(pickup).to.equal('pick-skat');
      expect(picked.request).to.eql([ 'ask-skat', 1 ]);
      expect(game.state.hands[1]).to.have.length(12);
    });


    it('should exclude jacks when discarding in Schieberamsch', function() {

      // given
      const strategy = new DefaultStrategy();
      strategy.evaluateHand = () => {
        throw new Error('Schieberamsch is already declared');
      };
      const bot = new Automa(strategy);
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
      const [ discard, cards ] = bot.next(game, 'ask-skat', 1);
      const { request } = game.next(discard, 1, cards);

      // then
      expect(request).to.eql([ 'ask-pick-skat', 2 ]);
      expect(game.state.hands[1]).to.have.length(10);
      expect(game.state.skat).to.have.length(2);
      expect(game.state.skat.every(card => !card.endsWith('J'))).to.be.true;
    });
  });


  describe('Ramsch', function() {

    it('should play Ramsch through existing requests and observations', function() {

      // given
      const observations = [];
      const requests = [];
      class Strategy extends DefaultStrategy {
        observeDeclaration(context, declaration) {
          observations.push(declaration);
        }

        chooseCard(context, hand, trick) {
          requests.push(context);
          return hand.find(card => isValidTrickCard(card, trick, hand, context.game.suit));
        }
      }
      const game = new Game();
      const bots = [ 0, 1, 2 ].map(() => new Automa(new Strategy()));

      // when
      game.next('start');
      game.next('pass', 2);
      game.next('pass', 0);
      game.next('pass', 1);
      let next = act(game, bots, 'declare', null, { suit: Ramsch });

      expect(observations).to.eql(Array(3).fill({ player: null, suit: Ramsch, modifiers: 0 }));

      while (next[0] !== 'end') {
        const [ step, player ] = next;
        const [ action, ...args ] = bots[player].next(game, step, player);
        next = act(game, bots, action, player, ...args);
      }

      // then
      expect(requests).to.have.length(30);
      expect(requests.every(context => context.game.player === null)).to.be.true;
      expect(game.state.tricks).to.have.length(10);
      expect(game.state.hands.flat()).to.have.length(0);
      expect(game.state.tricks.flat().map(play => play[1]).concat(game.state.skat).sort()).to.eql(AllCards.slice().sort());

      expect(game.getResult()).to.exist;
    });
  });


  /** @return {import('../../src/automa/types').Strategy} */
  function createStrategy() {
    return {
      chooseBid: () => [ 'pass' ],
      acknowledgeBid: () => [ 'pass' ],
      chooseSkat: () => [ 'pick-skat' ],
      chooseDeclaration: () => [ 'declare', { suit: Clubs, modifiers: NoModifiers } ],
      dropSkat: (context, hand) => [ hand[0], hand[1] ],
      chooseCard: (context, hand) => hand[0],
      observeBid() {},
      observeDeclaration() {},
      observeTrick() {},
      reset() {}
    };
  }

  function createGame(modifiers = Hand) {
    const game = new Game();

    Object.assign(game.state, {
      hands: [ [ '♣7', '♥A' ], [], [] ],
      skat: [ '♦7', '♦8' ],
      bidding: { bid: 18 },
      game: { suit: Clubs, modifiers },
      currentTrick: [ [ 1, '♣A' ] ],
      player: 0
    });

    return game;
  }

  // The host notifies observers only after the engine accepts an action.
  function act(game, bots, action, player, ...args) {
    const { request, observations } = game.next(action, player, ...args);
    for (const [ observation, recipient ] of observations) {
      bots[recipient].observe(observation, recipient);
    }
    return request;
  }


  describe('bidding decisions', function() {

    it('should allow bidding jumps without hand evaluation or adapter memory', function() {

      // given
      const game = createGame();
      const strategy = createStrategy();

      strategy.chooseBid = (context, hand) => {
        expect(context).to.eql({ player: 0, phase: 'bid', bid: 18 });
        expect(hand).to.equal(game.state.hands[0]);

        return [ 'bid', 48 ];
      };

      // when
      const decision = new Automa(strategy).next(game, 'ask-bid', 0);

      // then
      expect(decision).to.eql([ 'bid', 48 ]);
    });


    it('should forward acknowledgement choices unchanged', function() {

      // given
      const game = createGame();
      const strategy = createStrategy();

      strategy.acknowledgeBid = (context, hand) => {
        expect(context).to.eql({ player: 0, phase: 'ack', bid: 18 });
        expect(hand).to.equal(game.state.hands[0]);

        return [ 'ack' ];
      };
      const bot = new Automa(strategy);

      // when
      const acknowledgement = bot.next(game, 'ask-ack', 0);

      // then
      expect(acknowledgement).to.eql([ 'ack' ]);
    });


    it('should allow a bidder to pass without hand evaluation', function() {

      // given
      const bot = new Automa(createStrategy());
      const game = createGame();

      // when
      const bid = bot.next(game, 'ask-bid', 0);

      // then
      expect(bid).to.eql([ 'pass' ]);
    });


    it('should allow a listener to pass without hand evaluation', function() {

      // given
      const bot = new Automa(createStrategy());
      const game = createGame();

      // when
      const decision = bot.next(game, 'ask-ack', 0);

      // then
      expect(decision).to.eql([ 'pass' ]);
    });
  });


  describe('pickup and declaration decisions', function() {

    describe('before a declarer chooses a game', function() {

      it('should provide the prospective game to the pickup decision', function() {

        // given
        const strategy = createStrategy();
        const contexts = [];
        strategy.chooseSkat = (context) => {
          contexts.push(context);
          return [ 'pass-skat' ];
        };
        const bot = new Automa(strategy);
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('bid', 0, 18);
        game.next('pass', 1);

        // when
        const decision = bot.next(game, 'ask-pick-skat', 0);

        // then
        expect(decision).to.eql([ 'pass-skat' ]);
        expect(contexts).to.eql([
          { player: 0, phase: 'pickup', bid: 18, game: { suit: null, modifiers: Hand, player: 0 } }
        ]);
      });
    });


    describe('after Schieberamsch is declared', function() {

      it('should provide the declared game to the pickup decision', function() {

        // given
        const strategy = createStrategy();
        const contexts = [];
        strategy.chooseSkat = (context) => {
          contexts.push(context);
          return [ 'pass-skat' ];
        };
        const bot = new Automa(strategy);
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('pass', 1);
        game.next('declare', null, { suit: Schieberamsch });

        // when
        const decision = bot.next(game, 'ask-pick-skat', 1);

        // then
        expect(decision).to.eql([ 'pass-skat' ]);
        expect(contexts).to.eql([
          { player: 1, phase: 'pickup', bid: null, game: { suit: Schieberamsch, modifiers: 0, player: null } }
        ]);
      });
    });


    it('should forward declaration choices unchanged', function() {

      // given
      const strategy = createStrategy();
      strategy.chooseDeclaration = () => [ 'declare', { suit: Null, modifiers: Overt } ];
      const bot = new Automa(strategy);
      const game = createGame();

      // when
      const declaration = bot.next(game, 'ask-declare', 0);

      // then
      expect(declaration).to.eql([ 'declare', { suit: Null, modifiers: Overt } ]);
    });


    it('should choose Hand through the pickup decision, not declaration', function() {

      // given
      const game = new Game();
      const strategy = new DefaultStrategy();
      const phases = [];

      strategy.evaluateHand = (context) => {
        phases.push(context.phase);
        return { suit: Null, modifiers: Hand, value: 35 };
      };
      const bot = new Automa(strategy);
      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 35);
      game.next('pass', 1);

      // when
      const [ action ] = bot.next(game, 'ask-pick-skat', 0);

      game.next(action, 0);
      const [ declaration, value ] = bot.next(game, 'ask-declare', 0);
      game.next(declaration, 0, value);

      // then
      expect(action).to.equal('pass-skat');
      expect(value).to.eql({ suit: Null, modifiers: 0 });
      expect(game.state.game.modifiers).to.equal(Hand);
      expect(phases).to.eql([ 'pickup', 'declare' ]);
    });


    it('should not remember a proposed pickup that the engine rejects', function() {

      // given
      const game = new Game();
      const strategy = new DefaultStrategy();

      strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 24 });
      const bot = new Automa(strategy);

      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);

      // when
      const [ pickup ] = bot.next(game, 'ask-pick-skat', 0);

      // then
      expect(pickup).to.equal('pick-skat');
      expect(() => game.next(pickup, 1)).to.throw('unexpected actor');
      expect(bot.next(game, 'ask-pick-skat', 0)).to.eql([ 'pick-skat' ]);
    });


    it('should declare after the engine accepts pickup and discard', function() {

      // given
      const game = new Game();
      const strategy = new DefaultStrategy();
      strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 24 });
      const bot = new Automa(strategy);
      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);
      const [ pickup ] = bot.next(game, 'ask-pick-skat', 0);

      // when
      game.next(pickup, 0);
      const [ discard, cards ] = bot.next(game, 'ask-skat', 0);

      game.next(discard, 0, cards);

      // then
      expect(bot.next(game, 'ask-declare', 0)).to.eql([
        'declare', { suit: Clubs, modifiers: NoModifiers }
      ]);
      expect(game.state.game.modifiers & Hand).to.equal(0);
    });


    it('should provide the prospective game to declaration after pickup', function() {

      // given
      const game = new Game();
      const strategy = createStrategy();
      const contexts = [];

      strategy.chooseDeclaration = (context) => {
        contexts.push(context);

        return [ 'declare', { suit: Clubs, modifiers: NoModifiers } ];
      };
      const bot = new Automa(strategy);

      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 48);
      game.next('pass', 1);

      const [ pickup ] = bot.next(game, 'ask-pick-skat', 0);
      game.next(pickup, 0);
      const [ discard, cards ] = bot.next(game, 'ask-skat', 0);
      game.next(discard, 0, cards);

      // when
      const [ declare, declaration ] = bot.next(game, 'ask-declare', 0);
      const { request } = game.next(declare, 0, declaration);

      // then
      expect(contexts).to.eql([
        { player: 0, phase: 'declare', bid: 48, game: { suit: null, modifiers: NoModifiers, player: 0 } }
      ]);
      expect(request).to.eql([ 'ask-card', 1 ]);
    });


    it('should leave Hand enforcement to the engine', function() {

      // given
      const game = new Game();
      const strategy = createStrategy();
      const bot = new Automa(strategy);

      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);
      game.next('pick-skat', 0);
      game.next('put-skat', 0, game.state.hands[0].slice(0, 2));
      strategy.chooseDeclaration = () => [ 'declare', { suit: Clubs, modifiers: Hand } ];

      // when
      const [ action, declaration ] = bot.next(game, 'ask-declare', 0);

      // then
      expect(() => game.next(action, 0, declaration)).to.throw('cannot declare Hand');
      expect(game.state.game.modifiers & Hand).to.equal(0);
    });


    describe('when the declarer plays Hand', function() {

      let game, bot, contexts;

      beforeEach(function() {
        const strategy = createStrategy();
        contexts = [];
        strategy.chooseDeclaration = (context) => {
          contexts.push(context);
          return [ 'declare', { suit: Clubs, modifiers: NoModifiers } ];
        };
        strategy.chooseCard = (context, hand) => {
          contexts.push(context);
          return hand[0];
        };
        bot = new Automa(strategy);
        game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('bid', 1, 18);
        game.next('pass-skat', 1);
      });


      it('should expose Hand to the declaration decision', function() {

        // given
        const player = 1;

        // when
        bot.next(game, 'ask-declare', player);

        // then
        expect(contexts).to.have.length(1);
        expect(contexts[0].game.modifiers & Hand).to.equal(Hand);
      });


      it('should expose Hand to the card decision', function() {

        // given
        game.next('declare', 1, { suit: Clubs });

        // when
        bot.next(game, 'ask-card', 1);

        // then
        expect(contexts).to.have.length(1);
        expect(contexts[0].game.modifiers & Hand).to.equal(Hand);
      });
    });


    describe('when the declarer exchanged the skat', function() {

      let game, bot, contexts;

      beforeEach(function() {
        const strategy = createStrategy();
        contexts = [];
        strategy.chooseDeclaration = (context) => {
          contexts.push(context);
          return [ 'declare', { suit: Clubs, modifiers: NoModifiers } ];
        };
        strategy.chooseCard = (context, hand) => {
          contexts.push(context);
          return hand[0];
        };
        bot = new Automa(strategy);
        game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('bid', 1, 18);
        game.next('pick-skat', 1);
        game.next('put-skat', 1, game.state.hands[1].slice(0, 2));
      });


      it('should expose the removed Hand modifier to the declaration decision', function() {

        // given
        const player = 1;

        // when
        bot.next(game, 'ask-declare', player);

        // then
        expect(contexts).to.have.length(1);
        expect(contexts[0].game.modifiers & Hand).to.equal(0);
      });


      it('should expose the removed Hand modifier to the card decision', function() {

        // given
        game.next('declare', 1, { suit: Clubs });

        // when
        bot.next(game, 'ask-card', 1);

        // then
        expect(contexts).to.have.length(1);
        expect(contexts[0].game.modifiers & Hand).to.equal(0);
      });
    });
  });


  describe('card decisions', function() {

    it('should pass the current hand and trick to card selection', function() {

      // given
      const game = createGame();
      const strategy = createStrategy();

      strategy.chooseCard = (context, hand, trick) => {
        expect(context).to.eql({
          player: 0, game: { suit: Clubs, modifiers: Hand, player: 0 }
        });
        expect(hand).to.equal(game.state.hands[0]);
        expect(trick).to.equal(game.state.currentTrick);

        return '♣7';
      };

      // when
      const custom = new Automa(strategy).next(game, 'ask-card', 0);
      const defaultDecision = new Automa().next(game, 'ask-card', 0);

      // then
      expect(custom).to.eql([ 'play-card', '♣7' ]);
      expect(defaultDecision).to.eql([ 'play-card', '♣7' ]);
    });
  });


  describe('default strategy', function() {

    it('should keep hand evaluation as a default-strategy helper', function() {

      // given
      const game = createGame();
      const strategy = new DefaultStrategy();
      const contexts = [];

      strategy.evaluateHand = (context, hand) => {
        contexts.push(context);
        expect(hand).to.equal(game.state.hands[0]);

        return { suit: Clubs, modifiers: NoModifiers, value: 24 };
      };
      const bot = new Automa(strategy);

      // when
      expect(bot.next(game, 'ask-bid', 0)).to.eql([ 'bid', 20 ]);
      expect(bot.next(game, 'ask-ack', 0)).to.eql([ 'ack' ]);
      game.state.bidding = {};
      expect(bot.next(game, 'ask-bid', 0)).to.eql([ 'bid', 18 ]);
      game.state.hands[0] = [ '♦7', '♦8', '♣A' ];
      const [ action, cards ] = bot.next(game, 'ask-skat', 0);

      // then
      expect(action).to.equal('put-skat');
      expect(cards).to.have.members([ '♦7', '♦8' ]);
      expect(contexts.map(context => context.phase)).to.eql([ 'bid', 'ack', 'bid', 'discard' ]);
      expect(contexts[2].bid).to.equal(null);
    });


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


    it('should discard two cards in Null even without two point cards', function() {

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


  describe('observations', function() {

    it('should observe ordinary skat exchanges with actor-only private cards', function() {

      // given
      const game = new Game();
      const events = [ [], [], [] ];
      const bots = events.map(observations => {
        const strategy = createStrategy();
        strategy.observeSkat = (context, observation) => observations.push(observation);
        return new Automa(strategy);
      });
      game.next('start');
      act(game, bots, 'pass', 2);
      act(game, bots, 'bid', 0, 24);
      act(game, bots, 'pass', 1);
      const incoming = game.state.skat.slice();

      // when
      act(game, bots, 'pick-skat', 0);
      const hand = game.state.hands[0];
      const discarded = hand.slice(0, 2);
      act(game, bots, 'put-skat', 0, discarded);

      // then
      expect(events[0]).to.eql([
        { player: 0, action: 'pick-skat', cards: incoming },
        { player: 0, action: 'put-skat', cards: discarded }
      ]);
      for (const seat of [ 1, 2 ]) {
        expect(events[seat]).to.eql([
          { player: 0, action: 'pick-skat' },
          { player: 0, action: 'put-skat' }
        ]);
      }
      expect(events[0][0].cards).not.to.equal(game.state.skat);
      expect(events[0][1].cards).not.to.equal(game.state.skat);
    });


    it('should notify all bots of accepted auction actions, including bots that passed', function() {

      // given
      const game = new Game();
      const heard = [ [], [], [] ];
      const bots = heard.map((observations, seat) => {
        const strategy = createStrategy();

        strategy.observeBid = (context, observation) => {
          expect(context).to.eql({ player: seat });
          expect(observation).to.have.all.keys('player', 'action', 'bid');
          observations.push(observation);
        };

        return new Automa(strategy);
      });

      game.next('start');

      // when
      act(game, bots, 'pass', 2);
      act(game, bots, 'bid', 0, 24);
      act(game, bots, 'ack', 1);
      act(game, bots, 'bid', 0, 30);
      expect(act(game, bots, 'pass', 1)).to.eql([ 'ask-pick-skat', 0 ]);

      // then
      heard.forEach(observations => {
        expect(observations).to.eql([
          { player: 2, action: 'pass', bid: null },
          { player: 0, action: 'bid', bid: 24 },
          { player: 1, action: 'ack', bid: 24 },
          { player: 0, action: 'bid', bid: 30 },
          { player: 1, action: 'pass', bid: 30 }
        ]);
      });
    });


    it('should not change strategy state for a rejected bid', function() {

      // given
      const game = new Game();
      const strategy = createStrategy();
      const heard = [];
      let amount = 17;

      strategy.chooseBid = () => [ 'bid', amount ];
      strategy.observeBid = (context, observation) => {
        heard.push(observation);
      };
      const bot = new Automa(strategy);
      const bots = [ bot, new Automa(), new Automa() ];

      game.next('start');
      act(game, bots, 'pass', 2);
      const before = heard.slice();

      // when
      const [ bid, invalidAmount ] = bot.next(game, 'ask-bid', 0);

      // then
      expect(heard).to.eql(before);
      expect(() => act(game, bots, bid, 0, invalidAmount)).to.throw('expected bid >= 18');
      expect(heard).to.eql(before);
      amount = 48;
      const [ retry, validAmount ] = bot.next(game, 'ask-bid', 0);

      act(game, bots, retry, 0, validAmount);
      expect(heard).to.eql([ ...before, { player: 0, action: 'bid', bid: 48 } ]);
    });


    it('should observe accepted declarations for every bot before the first card', function() {

      // given
      const game = new Game();
      const plans = [ [], [], [] ];
      const bots = plans.map((declarations, seat) => {
        const strategy = new DefaultStrategy();

        strategy.observeDeclaration = (context, observation) => {
          expect(context).to.eql({ player: seat });
          expect(game.state.tricks).to.eql([]);
          expect(observation).to.have.all.keys('player', 'suit', 'modifiers');
          declarations.push(observation);
        };
        strategy.chooseCard = (context, hand) => {
          expect(declarations).to.eql([ { player: 0, suit: Clubs, modifiers: Hand } ]);

          return hand[0];
        };

        return new Automa(strategy);
      });

      game.next('start');
      act(game, bots, 'pass', 2);
      act(game, bots, 'bid', 0, 24);
      act(game, bots, 'pass', 1);
      act(game, bots, 'pass-skat', 0);

      // when
      expect(act(game, bots, 'declare', 0, { suit: Clubs })).to.eql([ 'ask-card', 1 ]);

      // then
      plans.forEach(declarations => {
        expect(declarations).to.eql([ { player: 0, suit: Clubs, modifiers: Hand } ]);
      });
      expect(bots[1].next(game, 'ask-card', 1)[0]).to.equal('play-card');
    });


    describe('when the engine rejects a declaration', function() {

      it('should not notify any strategy of the rejected declaration', function() {

        // given
        const game = new Game();
        const plans = [ [], [], [] ];
        const bots = plans.map(observations => {
          const strategy = createStrategy();
          strategy.observeDeclaration = (context, observation) => observations.push(observation);
          return new Automa(strategy);
        });
        game.next('start');
        act(game, bots, 'pass', 2);
        act(game, bots, 'bid', 0, 24);
        act(game, bots, 'pass', 1);
        act(game, bots, 'pass-skat', 0);

        // when
        const declare = () => act(game, bots, 'declare', 0, { suit: Clubs, modifiers: Hand });

        // then
        expect(declare).to.throw('cannot declare Hand');
        expect(plans).to.eql([ [], [], [] ]);
      });
    });


    it('should observe that Hand no longer applies after an accepted skat exchange', function() {

      // given
      const game = new Game();
      const declarations = [];
      const strategy = createStrategy();

      strategy.observeDeclaration = (context, observation) => declarations.push(observation);
      const bots = [ new Automa(strategy), new Automa(), new Automa() ];

      game.next('start');
      act(game, bots, 'pass', 2);
      act(game, bots, 'bid', 0, 24);
      act(game, bots, 'pass', 1);

      // when
      act(game, bots, 'pick-skat', 0);
      act(game, bots, 'put-skat', 0, game.state.hands[0].slice(0, 2));
      act(game, bots, 'declare', 0, { suit: Clubs });

      // then
      expect(declarations).to.eql([ { player: 0, suit: Clubs, modifiers: NoModifiers } ]);
    });


    describe('strategy memory', function() {

      let heard, seen, bot;

      beforeEach(function() {
        heard = [];
        seen = [];
        const strategy = createStrategy();

        strategy.observeBid = (context, observation) => {
          heard.push(observation);
        };
        strategy.observeTrick = (context, trick) => {
          expect(context).to.have.all.keys('player', 'game');
          seen.push(...trick.map(play => play[1]));
        };
        strategy.chooseCard = () => {
          expect(heard).to.have.length(1);
          expect(seen).to.eql([ '♦7', '♦8', '♦9' ]);

          return '♣7';
        };
        strategy.reset = () => {
          heard = [];
          seen = [];
        };
        bot = new Automa(strategy);
      });


      it('should make accepted observations available to subsequent decisions', function() {

        // given
        const game = createGame();
        bot.observe({ type: 'bid', actor: 1, bid: 24 }, 0);
        bot.observe({
          type: 'trick-complete',
          game: { suit: Clubs, modifiers: Hand, player: 0 },
          trick: [ [ 0, '♦7' ], [ 1, '♦8' ], [ 2, '♦9' ] ]
        }, 0);

        // when
        const decision = bot.next(game, 'ask-card', 0);

        // then
        expect(decision).to.eql([ 'play-card', '♣7' ]);
        expect(heard).to.have.length(1);
        expect(seen).to.eql([ '♦7', '♦8', '♦9' ]);
      });


      it('should clear remembered observations on reset', function() {

        // given
        bot.observe({ type: 'bid', actor: 1, bid: 24 }, 0);
        bot.observe({
          type: 'trick-complete',
          game: { suit: Clubs, modifiers: Hand, player: 0 },
          trick: [ [ 0, '♦7' ], [ 1, '♦8' ], [ 2, '♦9' ] ]
        }, 0);

        // when
        bot.reset();

        // then
        expect(heard).to.eql([]);
        expect(seen).to.eql([]);
      });


      it('should keep state isolated between strategy instances', function() {

        // given
        const heard = [ [], [] ];
        const bots = heard.map(observations => {
          const strategy = createStrategy();

          strategy.observeBid = (context, observation) => observations.push(observation);

          return new Automa(strategy);
        });

        // when
        bots[0].observe({ type: 'bid', actor: 2, bid: 24 }, 0);

        // then
        expect(heard[0]).to.have.length(1);
        expect(heard[1]).to.eql([]);
      });
    });


    it('should observe all passes even when no game is declared', function() {

      // given
      const game = new Game();
      const heard = [];
      const strategy = createStrategy();

      strategy.observeBid = (context, observation) => heard.push(observation);
      const bots = [ new Automa(strategy), new Automa(), new Automa() ];

      // when
      let next = game.next('start').request;

      while (next[0] === 'ask-bid') {
        next = act(game, bots, 'pass', next[1]);
      }

      // then
      expect(next).to.eql([ 'ask-declare', null ]);
      expect(heard).to.have.length(3);
      expect(heard.every(observation => observation.action === 'pass' && observation.bid === null)).to.be.true;
    });


    it('should deliver completed tricks to every bot, including the final trick', function() {

      // given
      const game = new Game();
      const seen = [ [], [], [] ];
      const bots = seen.map((tricks, seat) => {
        const strategy = new DefaultStrategy();

        strategy.observeTrick = (context, trick) => {
          expect(context.player).to.equal(seat);
          expect(trick).to.have.length(3);
          tricks.push(trick);
        };

        return new Automa(strategy);
      });

      game.next('start');
      act(game, bots, 'pass', 2);
      act(game, bots, 'bid', 0, 18);
      act(game, bots, 'pass', 1);
      act(game, bots, 'pass-skat', 0);
      let next = act(game, bots, 'declare', 0, { suit: Clubs });

      // when
      while (next[0] !== 'end') {
        const [ step, player ] = next;
        const [ action, ...args ] = bots[player].next(game, step, player);

        next = act(game, bots, action, player, ...args);
      }

      // then
      seen.forEach(tricks => {
        expect(tricks).to.have.length(10);
        expect(new Set(tricks).size).to.equal(10);
        expect(tricks).to.eql(game.state.tricks);
      });
    });


    it('should observe the final trick when a Null game ends early', function() {

      // given
      const game = new Game();
      const seen = [ [], [], [] ];
      const bots = seen.map(tricks => {
        const strategy = new DefaultStrategy();

        strategy.observeTrick = (context, trick) => tricks.push(trick);

        return new Automa(strategy);
      });

      game.next('start');
      act(game, bots, 'pass', 2);
      act(game, bots, 'bid', 0, 18);
      act(game, bots, 'pass', 1);
      act(game, bots, 'pass-skat', 0);
      game.state.hands = [ [ '♣A' ], [ '♣7' ], [ '♣8' ] ];
      let next = act(game, bots, 'declare', 0, { suit: Null });

      // when
      while (next[0] !== 'end') {
        const [ step, player ] = next;
        const [ action, ...args ] = bots[player].next(game, step, player);

        next = act(game, bots, action, player, ...args);
      }

      // then
      expect(game.state.tricks).to.have.length(1);
      seen.forEach(tricks => expect(tricks).to.eql([ game.state.lastTrick ]));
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
