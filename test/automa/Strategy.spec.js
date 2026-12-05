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


describe('strategy adapter', function() {

  describe('skat exchange integration', function() {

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
        const bots = [ 0, 1, 2 ].map(player => new Automa({ player, strategy: new Strategy() }));

        // when
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('pass', 1);
        let next = act(game, bots, 'declare', null, { suit: Schieberamsch });

        while (next[0] !== 'ask-card') {
          const [ step, player ] = next;
          const [ action, ...args ] = bots[player].next(game, step);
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

  function createGame() {
    const game = new Game();

    Object.assign(game.state, {
      hands: [ [ '♣7', '♥A' ], [], [] ],
      bidding: { bid: 18 },
      game: { suit: Clubs, modifiers: Hand },
      currentTrick: [ [ 1, '♣A' ] ],
      player: 0
    });

    return game;
  }

  // The host notifies observers only after the engine accepts an action.
  function act(game, bots, action, player, ...args) {
    const { request, observations } = game.next(action, player, ...args);
    for (const [ observation, recipient ] of observations) {
      bots[recipient].observe(observation);
    }
    return request;
  }


  describe('configuration', function() {

    for (const { name, createBot } of [
      { name: 'without options', createBot: () => new Automa() },
      { name: 'with empty options', createBot: () => new Automa({}) }
    ]) {

      describe(name, function() {

        it('should use the default strategy after assigning a seat', function() {

          // given
          const bot = createBot();
          const game = new Game();
          game.next('start');

          // when
          bot.reset(2);
          const [ action, ...args ] = bot.next(game, 'ask-bid');

          // then
          expect([ 'pass', 'bid' ]).to.include(action);
          expect(() => game.next(action, 2, ...args)).not.to.throw();
        });
      });
    }


    describe('with only a strategy', function() {

      it('should use the strategy with the seat assigned before the deal', function() {

        // given
        const strategy = createStrategy();
        const decisions = [];
        const observations = [];
        strategy.chooseBid = (context, hand) => {
          decisions.push({ context, hand });
          return [ 'pass' ];
        };
        strategy.observeBid = context => observations.push(context);
        const bot = new Automa({ strategy });
        const game = new Game();
        game.next('start');

        // when
        bot.reset(2);
        bot.observe({ type: 'pass', actor: 1, bid: null });
        const decision = bot.next(game, 'ask-bid');

        // then
        expect(decision).to.eql([ 'pass' ]);
        expect(observations).to.eql([ { player: 2 } ]);
        expect(decisions[0].context).to.eql({ player: 2, phase: 'bid', bid: null });
        expect(decisions[0].hand).to.equal(game.state.hands[2]);
      });
    });
  });


  describe('player identity', function() {

    for (const player of [ 0, 1, 2 ]) {

      describe(`player ${player}`, function() {

        let game, bot, decisions, observations;

        beforeEach(function() {
          game = createGame();
          game.state.hands = [ [ '♣7' ], [ '♠8' ], [ '♥9' ] ];
          decisions = [];
          observations = [];
          const strategy = createStrategy();
          strategy.chooseBid = (context, hand) => {
            decisions.push({ context, hand });
            return [ 'pass' ];
          };
          strategy.observeBid = (context, observation) => {
            observations.push({ context, observation });
          };
          bot = new Automa({ player, strategy });
        });


        it('should use its bound player and hand for decisions', function() {

          // given
          const hand = game.state.hands[player];

          // when
          const decision = bot.next(game, 'ask-bid');

          // then
          expect(decision).to.eql([ 'pass' ]);
          expect(decisions).to.eql([ {
            context: { player, phase: 'bid', bid: 18 }, hand
          } ]);
          expect(decisions[0].hand).to.equal(hand);
        });


        it('should distinguish the observing player from the actor', function() {

          // given
          const actor = (player + 1) % 3;

          // when
          bot.observe({ type: 'bid', actor, bid: 24 });

          // then
          expect(observations).to.eql([ {
            context: { player },
            observation: { player: actor, action: 'bid', bid: 24 }
          } ]);
        });


        it('should retain its player for observations and decisions after reset', function() {

          // given
          bot.next(game, 'ask-bid');
          bot.observe({ type: 'bid', actor: player, bid: 24 });

          // when
          bot.reset();
          bot.observe({ type: 'pass', actor: (player + 1) % 3, bid: 24 });
          bot.next(game, 'ask-bid');

          // then
          expect(observations.map(({ context }) => context.player)).to.eql([ player, player ]);
          expect(decisions.map(({ context }) => context.player)).to.eql([ player, player ]);
          expect(decisions[1].hand).to.equal(game.state.hands[player]);
        });


        it('should use the next seat for observations and decisions after reassignment', function() {

          // given
          const nextPlayer = (player + 1) % 3;
          bot.next(game, 'ask-bid');

          // when
          bot.reset(nextPlayer);
          bot.observe({ type: 'bid', actor: player, bid: 24 });
          bot.next(game, 'ask-bid');

          // then
          expect(decisions.map(({ context }) => context.player)).to.eql([ player, nextPlayer ]);
          expect(decisions[1].hand).to.equal(game.state.hands[nextPlayer]);
          expect(observations[0].context).to.eql({ player: nextPlayer });
        });
      });
    }
  });


  describe('bidding decisions', function() {

    describe('before a bid is made', function() {

      it('should pass a null bid and the current hand to the strategy', function() {

        // given
        const game = new Game();
        game.next('start');
        const strategy = createStrategy();
        const contexts = [];
        strategy.chooseBid = (context, hand) => {
          contexts.push(context);
          expect(hand).to.equal(game.state.hands[2]);
          return [ 'pass' ];
        };
        const bot = new Automa({ player: 2, strategy });

        // when
        const decision = bot.next(game, 'ask-bid');

        // then
        expect(decision).to.eql([ 'pass' ]);
        expect(contexts).to.eql([ { player: 2, phase: 'bid', bid: null } ]);
      });
    });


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
      const decision = new Automa({ player: 0, strategy }).next(game, 'ask-bid');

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
      const bot = new Automa({ player: 0, strategy });

      // when
      const acknowledgement = bot.next(game, 'ask-ack');

      // then
      expect(acknowledgement).to.eql([ 'ack' ]);
    });


    it('should allow a bidder to pass without hand evaluation', function() {

      // given
      const bot = new Automa({ player: 0, strategy: createStrategy() });
      const game = createGame();

      // when
      const bid = bot.next(game, 'ask-bid');

      // then
      expect(bid).to.eql([ 'pass' ]);
    });


    it('should allow a listener to pass without hand evaluation', function() {

      // given
      const bot = new Automa({ player: 0, strategy: createStrategy() });
      const game = createGame();

      // when
      const decision = bot.next(game, 'ask-ack');

      // then
      expect(decision).to.eql([ 'pass' ]);
    });
  });


  describe('pickup decisions', function() {

    describe('before a declarer chooses a game', function() {

      it('should provide the prospective game to the pickup decision', function() {

        // given
        const strategy = createStrategy();
        const contexts = [];
        strategy.chooseSkat = (context) => {
          contexts.push(context);
          return [ 'pass-skat' ];
        };
        const bot = new Automa({ player: 0, strategy });
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('bid', 0, 18);
        game.next('pass', 1);

        // when
        const decision = bot.next(game, 'ask-pick-skat');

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
        const bot = new Automa({ player: 1, strategy });
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('pass', 1);
        game.next('declare', null, { suit: Schieberamsch });

        // when
        const decision = bot.next(game, 'ask-pick-skat');

        // then
        expect(decision).to.eql([ 'pass-skat' ]);
        expect(contexts).to.eql([
          { player: 1, phase: 'pickup', bid: null, game: { suit: Schieberamsch, modifiers: 0, player: null } }
        ]);
      });
    });


    it('should not remember a proposed pickup that the engine rejects', function() {

      // given
      const game = new Game();
      const strategy = new DefaultStrategy();

      strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 24 });
      const bot = new Automa({ player: 0, strategy });

      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);

      // when
      const [ pickup ] = bot.next(game, 'ask-pick-skat');

      // then
      expect(pickup).to.equal('pick-skat');
      expect(() => game.next(pickup, 1)).to.throw('unexpected actor');
      expect(bot.next(game, 'ask-pick-skat')).to.eql([ 'pick-skat' ]);
    });


  });


  describe('discard decisions', function() {

    describe('before declaration', function() {

      it('should pass the prospective game and current hand to discard selection', function() {

        // given
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('bid', 0, 18);
        game.next('pass', 1);
        game.next('pick-skat', 0);
        const strategy = createStrategy();
        const contexts = [];
        strategy.dropSkat = (context, hand) => {
          contexts.push(context);
          expect(hand).to.equal(game.state.hands[0]);
          return [ hand[0], hand[1] ];
        };
        const bot = new Automa({ player: 0, strategy });
        const cards = game.state.hands[0].slice(0, 2);

        // when
        const decision = bot.next(game, 'ask-skat');

        // then
        expect(decision).to.eql([ 'put-skat', cards ]);
        expect(contexts).to.eql([ {
          player: 0, phase: 'discard', bid: 18,
          game: { suit: null, modifiers: NoModifiers, player: 0 }
        } ]);
      });
    });


    describe('Schieberamsch', function() {

      it('should pass the declared game and current hand to discard selection', function() {

        // given
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('pass', 1);
        game.next('declare', null, { suit: Schieberamsch });
        game.next('pick-skat', 1);
        const strategy = createStrategy();
        const contexts = [];
        strategy.dropSkat = (context, hand) => {
          contexts.push(context);
          expect(hand).to.equal(game.state.hands[1]);
          const cards = hand.filter(card => !card.endsWith('J'));
          return [ cards[0], cards[1] ];
        };
        const bot = new Automa({ player: 1, strategy });
        const cards = game.state.hands[1].filter(card => !card.endsWith('J')).slice(0, 2);

        // when
        const decision = bot.next(game, 'ask-skat');

        // then
        expect(decision).to.eql([ 'put-skat', cards ]);
        expect(contexts).to.eql([ {
          player: 1, phase: 'discard', bid: null,
          game: { suit: Schieberamsch, modifiers: NoModifiers, player: null }
        } ]);
      });
    });
  });


  describe('loss settlement decisions', function() {

    function overbidGame() {
      const game = new Game();
      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 59);
      game.next('pass', 1);
      game.next('pick-skat', 0);
      game.next('put-skat', 0, game.state.hands[0].slice(0, 2));
      expect(game.next('declare', 0, { suit: Null }).request).to.eql([ 'ask-loss-game', 0 ]);
      return game;
    }


    it('should forward an explicit strategy choice using engine-valued loss options', function() {
      const game = overbidGame();
      const strategy = createStrategy();
      let chosenPoints = 0;
      strategy.chooseLossGame = (context, hand) => {
        expect(context).to.include({ player: 0, phase: 'settle-loss', bid: 59 });
        expect(hand).to.equal(game.state.hands[0]);
        expect(context.choices).to.have.length(5);
        expect(context.choices.every(choice => choice.points <= -118)).to.equal(true);
        chosenPoints = context.choices.filter(choice => choice.suit === Clubs)[0].points;
        return [ 'give-up', { suit: Clubs } ];
      };
      const bot = new Automa({ player: 0, strategy });
      const before = JSON.stringify(game.state);

      const [ action, ...args ] = bot.next(game, 'ask-loss-game');

      expect(JSON.stringify(game.state)).to.equal(before);
      expect(game.next(action, 0, ...args).request).to.eql([ 'end', null ]);
      expect(game.getResult().points[0]).to.eql([ [ 'points', chosenPoints ] ]);
    });


    it('should explicitly report a missing hook rather than invent a strategy choice', function() {
      const game = overbidGame();
      const bot = new Automa({ player: 0, strategy: createStrategy() });

      expect(() => bot.next(game, 'ask-loss-game')).to.throw('strategy must implement chooseLossGame');
    });


    it('should let the default strategy choose the favorable permitted loss', function() {
      const game = overbidGame();
      const strategy = new DefaultStrategy();
      const chooseLossGame = strategy.chooseLossGame.bind(strategy);
      let bestPoints;
      strategy.chooseLossGame = context => {
        bestPoints = Math.max(...context.choices.map(choice => choice.points));
        return chooseLossGame(context);
      };
      const bot = new Automa({ player: 0, strategy });

      const [ action, ...args ] = bot.next(game, 'ask-loss-game');
      game.next(action, 0, ...args);

      expect(game.getResult().outcome).to.equal('loss');
      expect(game.getResult().points[0]).to.eql([ [ 'points', bestPoints ] ]);
    });
  });


  describe('declaration decisions', function() {

    it('should forward declaration choices unchanged', function() {

      // given
      const strategy = createStrategy();
      strategy.chooseDeclaration = () => [ 'declare', { suit: Null, modifiers: Overt } ];
      const bot = new Automa({ player: 0, strategy });
      const game = new Game();
      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 18);
      game.next('pass', 1);
      game.next('pass-skat', 0);

      // when
      const declaration = bot.next(game, 'ask-declare');

      // then
      expect(declaration).to.eql([ 'declare', { suit: Null, modifiers: Overt } ]);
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
      const bot = new Automa({ player: 0, strategy });

      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 48);
      game.next('pass', 1);

      const [ pickup ] = bot.next(game, 'ask-pick-skat');
      game.next(pickup, 0);
      const [ discard, cards ] = bot.next(game, 'ask-skat');
      game.next(discard, 0, cards);

      // when
      const [ declare, declaration ] = bot.next(game, 'ask-declare');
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
      const bot = new Automa({ player: 0, strategy });

      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);
      game.next('pick-skat', 0);
      game.next('put-skat', 0, game.state.hands[0].slice(0, 2));
      strategy.chooseDeclaration = () => [ 'declare', { suit: Clubs, modifiers: Hand } ];

      // when
      const [ action, declaration ] = bot.next(game, 'ask-declare');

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
        bot = new Automa({ player: 1, strategy });
        game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('bid', 1, 18);
        game.next('pass-skat', 1);
      });


      it('should expose Hand to the declaration decision', function() {

        // given
        expect(game.state.player).to.equal(1);

        // when
        bot.next(game, 'ask-declare');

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
        bot = new Automa({ player: 1, strategy });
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
        expect(game.state.player).to.equal(1);

        // when
        bot.next(game, 'ask-declare');

        // then
        expect(contexts).to.have.length(1);
        expect(contexts[0].game.modifiers & Hand).to.equal(0);
      });


    });
  });


  describe('card decisions', function() {

    describe('when no strategy is supplied', function() {

      it('should delegate card selection to the default strategy', function() {

        // given
        const game = createGame();
        const bot = new Automa({ player: 0 });

        // when
        const decision = bot.next(game, 'ask-card');

        // then
        expect(decision).to.eql([ 'play-card', '♣7' ]);
      });
    });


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
      const custom = new Automa({ player: 0, strategy }).next(game, 'ask-card');

      // then
      expect(custom).to.eql([ 'play-card', '♣7' ]);
    });


    describe('Hand', function() {

      it('should expose Hand to the card decision', function() {

        // given
        const strategy = createStrategy();
        const contexts = [];
        strategy.chooseCard = (context, hand) => {
          contexts.push(context);
          return hand[0];
        };
        const bot = new Automa({ player: 1, strategy });
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('bid', 1, 18);
        game.next('pass-skat', 1);
        game.next('declare', 1, { suit: Clubs });

        // when
        bot.next(game, 'ask-card');

        // then
        expect(contexts).to.have.length(1);
        expect(contexts[0].game.modifiers & Hand).to.equal(Hand);
      });
    });


    describe('after exchanging the skat', function() {

      it('should expose the removed Hand modifier to the card decision', function() {

        // given
        const strategy = createStrategy();
        const contexts = [];
        strategy.chooseCard = (context, hand) => {
          contexts.push(context);
          return hand[0];
        };
        const bot = new Automa({ player: 1, strategy });
        const game = new Game();
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('bid', 1, 18);
        game.next('pick-skat', 1);
        game.next('put-skat', 1, game.state.hands[1].slice(0, 2));
        game.next('declare', 1, { suit: Clubs });

        // when
        bot.next(game, 'ask-card');

        // then
        expect(contexts).to.have.length(1);
        expect(contexts[0].game.modifiers & Hand).to.equal(0);
      });
    });


    describe('Ramsch', function() {

      it('should play through existing card requests and observations', function() {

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
        const bots = [ 0, 1, 2 ].map(player => new Automa({ player, strategy: new Strategy() }));

        // when
        game.next('start');
        game.next('pass', 2);
        game.next('pass', 0);
        game.next('pass', 1);
        let next = act(game, bots, 'declare', null, { suit: Ramsch });
        expect(observations).to.eql(Array(3).fill({ player: null, suit: Ramsch, modifiers: 0 }));

        while (next[0] !== 'end') {
          const [ step, player ] = next;
          const [ action, ...args ] = bots[player].next(game, step);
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
  });


  describe('observations', function() {

    it('should observe ordinary skat exchanges with actor-only private cards', function() {

      // given
      const game = new Game();
      const events = [ [], [], [] ];
      const bots = events.map((observations, seat) => {
        const strategy = createStrategy();
        strategy.observeSkat = (context, observation) => observations.push(observation);
        return new Automa({ player: seat, strategy });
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

        return new Automa({ player: seat, strategy });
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


    describe('when the engine rejects a bid', function() {

      let game, heard, amount, bot, bots, before;

      beforeEach(function() {
        game = new Game();
        heard = [];
        amount = 17;
        const strategy = createStrategy();
        strategy.chooseBid = () => [ 'bid', amount ];
        strategy.observeBid = (context, observation) => {
          heard.push(observation);
        };
        bot = new Automa({ player: 0, strategy });
        bots = [ bot, new Automa({ player: 1 }), new Automa({ player: 2 }) ];
        game.next('start');
        act(game, bots, 'pass', 2);
        before = heard.slice();
      });


      it('should not notify the strategy of the rejected bid', function() {

        // given
        const [ bid, invalidAmount ] = bot.next(game, 'ask-bid');

        // when
        const submit = () => act(game, bots, bid, 0, invalidAmount);

        // then
        expect(heard).to.eql(before);
        expect(submit).to.throw('expected bid >= 18');
        expect(heard).to.eql(before);
      });


      it('should notify the strategy of an accepted retry', function() {

        // given
        const [ bid, invalidAmount ] = bot.next(game, 'ask-bid');
        expect(() => act(game, bots, bid, 0, invalidAmount)).to.throw('expected bid >= 18');
        amount = 48;

        // when
        const [ retry, validAmount ] = bot.next(game, 'ask-bid');
        act(game, bots, retry, 0, validAmount);

        // then
        expect(heard).to.eql([ ...before, { player: 0, action: 'bid', bid: 48 } ]);
      });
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

        return new Automa({ player: seat, strategy });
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
      expect(bots[1].next(game, 'ask-card')[0]).to.equal('play-card');
    });


    describe('when the engine rejects a declaration', function() {

      it('should not notify any strategy of the rejected declaration', function() {

        // given
        const game = new Game();
        const plans = [ [], [], [] ];
        const bots = plans.map((observations, seat) => {
          const strategy = createStrategy();
          strategy.observeDeclaration = (context, observation) => observations.push(observation);
          return new Automa({ player: seat, strategy });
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
      const bots = [ new Automa({ player: 0, strategy }), new Automa({ player: 1 }), new Automa({ player: 2 }) ];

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


    it('should observe all passes even when no game is declared', function() {

      // given
      const game = new Game();
      const heard = [];
      const strategy = createStrategy();

      strategy.observeBid = (context, observation) => heard.push(observation);
      const bots = [ new Automa({ player: 0, strategy }), new Automa({ player: 1 }), new Automa({ player: 2 }) ];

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

        return new Automa({ player: seat, strategy });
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
        const [ action, ...args ] = bots[player].next(game, step);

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
      const bots = seen.map((tricks, seat) => {
        const strategy = new DefaultStrategy();

        strategy.observeTrick = (context, trick) => tricks.push(trick);

        return new Automa({ player: seat, strategy });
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
        const [ action, ...args ] = bots[player].next(game, step);

        next = act(game, bots, action, player, ...args);
      }

      // then
      expect(game.state.tricks).to.have.length(1);
      seen.forEach(tricks => expect(tricks).to.eql([ game.state.lastTrick ]));
    });
  });


  describe('strategy memory', function() {

    it('should clear per-deal memory while retaining learned state across seat changes', function() {

      // given
      const learned = [];
      let perDeal = [];
      const strategy = createStrategy();
      strategy.observeBid = (context, observation) => {
        learned.push({ seat: context.player, bid: observation.bid });
        perDeal.push(observation);
      };
      strategy.reset = () => {
        perDeal = [];
      };
      const bot = new Automa({ player: 0, strategy });
      bot.observe({ type: 'bid', actor: 2, bid: 24 });

      // when
      bot.reset(2);
      bot.observe({ type: 'bid', actor: 1, bid: 30 });

      // then
      expect(perDeal).to.eql([ { player: 1, action: 'bid', bid: 30 } ]);
      expect(learned).to.eql([ { seat: 0, bid: 24 }, { seat: 2, bid: 30 } ]);
    });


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
      bot = new Automa({ player: 0, strategy });
    });


    it('should make accepted observations available to subsequent decisions', function() {

      // given
      const game = createGame();
      bot.observe({ type: 'bid', actor: 1, bid: 24 });
      bot.observe({
        type: 'trick-complete',
        game: { suit: Clubs, modifiers: Hand, player: 0 },
        trick: [ [ 0, '♦7' ], [ 1, '♦8' ], [ 2, '♦9' ] ]
      });

      // when
      const decision = bot.next(game, 'ask-card');

      // then
      expect(decision).to.eql([ 'play-card', '♣7' ]);
      expect(heard).to.have.length(1);
      expect(seen).to.eql([ '♦7', '♦8', '♦9' ]);
    });


    it('should clear remembered observations on reset', function() {

      // given
      bot.observe({ type: 'bid', actor: 1, bid: 24 });
      bot.observe({
        type: 'trick-complete',
        game: { suit: Clubs, modifiers: Hand, player: 0 },
        trick: [ [ 0, '♦7' ], [ 1, '♦8' ], [ 2, '♦9' ] ]
      });

      // when
      bot.reset();

      // then
      expect(heard).to.eql([]);
      expect(seen).to.eql([]);
    });


    it('should keep state isolated between strategy instances', function() {

      // given
      const heard = [ [], [] ];
      const bots = heard.map((observations, seat) => {
        const strategy = createStrategy();
        strategy.observeBid = (context, observation) => observations.push(observation);
        return new Automa({ player: seat, strategy });
      });

      // when
      bots[0].observe({ type: 'bid', actor: 2, bid: 24 });

      // then
      expect(heard[0]).to.have.length(1);
      expect(heard[1]).to.eql([]);
    });
  });

});
