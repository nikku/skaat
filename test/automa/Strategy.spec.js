import { expect } from '../chai.js';

import {
  Automa,
  Clubs,
  DefaultStrategy,
  Game,
  NoModifiers,
  Null
} from '../../src/index.js';

import { withMemory } from '../../src/automa/Util.js';

describe('bot strategies', function() {

  function createGame() {
    const game = new Game();

    Object.assign(game.state, {
      hands: [ [ '♣7', '♥A' ], [], [] ],
      skat: [ '♦7', '♦8' ],
      bidding: { bid: 18 },
      game: { suit: Clubs, modifiers: NoModifiers },
      currentTrick: [ [ 1, '♣A' ] ],
      player: 0
    });

    return game;
  }


  it('should pass player context and retain evaluation memory', function() {
    const game = createGame();
    const initialMemory = { evaluations: 0 };
    const contexts = [];
    const strategy = new DefaultStrategy();

    strategy.evaluateHand = (context, hand) => {
      contexts.push(context);

      expect(hand).to.equal(game.state.hands[0]);

      return {
        value: { suit: Clubs, modifiers: NoModifiers, value: 24 },
        memory: { evaluations: context.memory.evaluations + 1 }
      };
    };

    const bot = new Automa(strategy, initialMemory);

    expect(bot.next(game, 'ask-bid', 0)).to.eql([ 'bid', 20 ]);
    expect(bot.next(game, 'ask-ack', 0)).to.eql([ 'ack' ]);
    expect(contexts).to.eql([
      { player: 0, memory: initialMemory, phase: 'bid', bid: 18, pickedSkat: false },
      { player: 0, memory: { evaluations: 1 }, phase: 'ack', bid: 18, pickedSkat: false }
    ]);
    expect(initialMemory).to.eql({ evaluations: 0 });
  });


  it('should pass game context and retain discard and card-selection memory', function() {
    const game = createGame();
    const strategy = new DefaultStrategy();

    strategy.dropSkat = (context, hand) => {
      expect(context).to.eql({
        player: 0, memory: {}, phase: 'discard', bid: 18, pickedSkat: false
      });
      expect(hand).to.equal(game.state.hands[0]);

      return {
        value: [ '♣7', '♥A' ],
        memory: { discarded: true }
      };
    };

    strategy.chooseCard = (context, hand, trick) => {
      expect(context).to.eql({
        player: 0,
        memory: { discarded: true },
        game: { suit: Clubs, modifiers: NoModifiers, player: 0 }
      });
      expect(hand).to.equal(game.state.hands[0]);
      expect(trick).to.equal(game.state.currentTrick);

      return {
        value: '♣7',
        memory: { played: true }
      };
    };

    strategy.evaluateHand = (context) => {
      expect(context.memory).to.eql({ played: true });

      return { suit: Clubs, modifiers: NoModifiers, value: 24 };
    };

    const bot = new Automa(strategy);

    expect(bot.next(game, 'ask-skat', 0)).to.eql([ 'put-skat', [ '♣7', '♥A' ] ]);
    expect(bot.next(game, 'ask-card', 0)).to.eql([ 'play-card', '♣7' ]);
    expect(bot.next(game, 'ask-bid', 0)).to.eql([ 'bid', 20 ]);
  });


  it('should reset memory and skat pickup between games', function() {
    const game = createGame();
    const strategy = new DefaultStrategy();
    const memories = [];
    const contexts = [];

    strategy.evaluateHand = (context) => {
      memories.push(context.memory);
      contexts.push(context);

      return {
        value: { suit: Clubs, modifiers: NoModifiers, value: 24 },
        memory: { evaluated: true }
      };
    };

    const bot = new Automa(strategy, { previous: true });

    expect(bot.next(game, 'ask-declare', 0)).to.eql([ 'pick-skat' ]);
    expect(bot.next(game, 'ask-declare', 0)).to.eql([
      'declare', { suit: Clubs, modifiers: NoModifiers }
    ]);

    bot.reset();

    expect(bot.next(game, 'ask-declare', 0)).to.eql([ 'pick-skat' ]);
    expect(memories).to.eql([
      { previous: true },
      { evaluated: true },
      {}
    ]);
    expect(contexts.map(context => context.pickedSkat)).to.eql([ false, true, false ]);
    expect(contexts.every(context => context.phase === 'declare' && context.bid === 18)).to.be.true;
  });


  it('should discard distinct cards without changing the hand', function() {
    const strategy = new DefaultStrategy();
    const random = Math.random;
    const hand = /** @type { import('../../src/types').Card[] } */ ([
      '♦7', '♦8', '♣A'
    ]);

    strategy.evaluateHand = () => ({
      suit: Clubs,
      modifiers: NoModifiers,
      value: 24
    });

    // Repeatedly select the first available card, exposing duplicate picks.
    Math.random = () => 0;

    try {
      expect(strategy.dropSkat({
        player: 0, memory: {}, phase: 'discard', bid: 18, pickedSkat: true
      }, hand)).to.eql({
        value: [ '♦7', '♦8' ],
        memory: {}
      });
      expect(hand).to.eql([ '♦7', '♦8', '♣A' ]);
    } finally {
      Math.random = random;
    }
  });


  it('should choose a legal card using the default strategy', function() {
    const game = createGame();
    const bot = new Automa();

    expect(bot.next(game, 'ask-card', 0)).to.eql([ 'play-card', '♣7' ]);
  });


  it('should discard two cards even when only one non-trump is available', function() {
    const strategy = new DefaultStrategy();
    const hand = /** @type { import('../../src/types').Card[] } */ ([
      '♣J', '♠J', '♥J', '♦J',
      '♣A', '♣10', '♣K', '♣Q', '♣9', '♣8', '♣7',
      '♦7'
    ]);
    const { value: skat } = withMemory(strategy.dropSkat({
      player: 0, memory: {}, phase: 'discard', bid: 18, pickedSkat: true
    }, hand), {});

    expect(skat).to.have.length(2);
    expect(new Set(skat).size).to.equal(2);
    expect(skat).to.include('♦7');
    expect(skat.every(card => hand.includes(card))).to.be.true;
    expect(hand).to.have.length(12);
  });


  it('should discard two cards in Null even without two point cards', function() {
    const strategy = new DefaultStrategy();
    const hand = /** @type { import('../../src/types').Card[] } */ ([
      '♣7', '♣8', '♣9', '♠7', '♠8', '♠9',
      '♥7', '♥8', '♥9', '♦7', '♦8', '♦9'
    ]);
    const { value: skat } = withMemory(strategy.dropSkat({
      player: 0, memory: {}, phase: 'discard', bid: 18, pickedSkat: true
    }, hand), {});

    expect(skat).to.have.length(2);
    expect(new Set(skat).size).to.equal(2);
    expect(skat.every(card => hand.includes(card))).to.be.true;
    expect(hand).to.have.length(12);
  });


  it('should distinguish an opening bid from an existing bid', function() {
    const game = createGame();
    const strategy = new DefaultStrategy();
    const contexts = [];

    game.state.bidding = {};
    strategy.evaluateHand = (context) => {
      contexts.push(context);

      return { suit: Clubs, modifiers: NoModifiers, value: -1 };
    };

    expect(new Automa(strategy).next(game, 'ask-bid', 0)).to.eql([ 'pass' ]);
    expect(contexts[0]).to.include({ phase: 'bid', bid: null, pickedSkat: false });
  });


  it('should pass discard phase through the default hand evaluation', function() {
    const game = createGame();
    const strategy = new DefaultStrategy();
    const contexts = [];

    strategy.evaluateHand = (context) => {
      contexts.push(context);

      return { suit: Clubs, modifiers: NoModifiers, value: 24 };
    };

    game.state.hands[0] = [ '♦7', '♦8', '♣A' ];
    const bot = new Automa(strategy);

    bot.next(game, 'ask-declare', 0);
    bot.next(game, 'ask-skat', 0);

    expect(contexts[1]).to.eql({
      player: 0, memory: {}, phase: 'discard', bid: 18, pickedSkat: true
    });
  });


  it('should observe only the supplied trick and retain or replace memory', function() {
    const game = createGame();
    const strategy = new DefaultStrategy();
    const trick = /** @type { import('../../src/types').Trick } */ ([
      [ 0, '♣7' ], [ 1, '♣8' ], [ 2, '♣9' ]
    ]);
    const observations = [];

    strategy.observeTrick = (context, observedTrick) => {
      expect(context).to.have.all.keys('player', 'memory', 'game');
      expect(context.game).to.eql({ suit: Clubs, modifiers: NoModifiers, player: 0 });
      expect(observedTrick).to.equal(trick);
      observations.push(context.memory);

      if (observations.length === 1) {
        return { value: undefined, memory: { seen: trick.map(play => play[1]) } };
      }
    };

    const bot = new Automa(strategy);

    bot.observeTrick(game, 1, trick);
    bot.observeTrick(game, 1, trick);
    bot.observeTrick(game, 1, trick);

    expect(observations).to.eql([
      {},
      { seen: [ '♣7', '♣8', '♣9' ] },
      { seen: [ '♣7', '♣8', '♣9' ] }
    ]);

    bot.reset();
    bot.observeTrick(game, 1, trick);

    expect(observations[3]).to.eql({});
  });


  it('should make observation memory available to the next decision', function() {
    const game = createGame();
    const strategy = new DefaultStrategy();

    strategy.observeTrick = () => ({
      value: undefined,
      memory: { observed: true }
    });
    strategy.chooseCard = (context) => {
      expect(context.memory).to.eql({ observed: true });

      return '♣7';
    };

    const bot = new Automa(strategy);

    bot.observeTrick(game, 0, [ [ 0, '♦7' ], [ 1, '♦8' ], [ 2, '♦9' ] ]);

    expect(bot.next(game, 'ask-card', 0)).to.eql([ 'play-card', '♣7' ]);
  });


  it('should deliver completed tricks to every bot, including the final trick', function() {
    const game = new Game();
    const observations = [ [], [], [] ];
    const bots = observations.map((observed, player) => {
      const strategy = new DefaultStrategy();

      strategy.observeTrick = (context, trick) => {
        expect(context.player).to.equal(player);
        expect(trick).to.have.length(3);
        expect(context.memory.count || 0).to.equal(observed.length);
        observed.push(trick);

        return { value: undefined, memory: { count: observed.length } };
      };

      return new Automa(strategy);
    });

    game.next('start');
    game.next('pass', 2);
    game.next('bid', 0, 18);
    game.next('pass', 1);
    let next = game.next('declare', 0, { suit: Clubs });

    while (next[0] !== 'end') {
      const [ step, player ] = next;
      const [ action, ...args ] = bots[player].next(game, step, player);

      next = game.next(action, player, ...args);

      if (action === 'play-card' && game.state.currentTrick.length === 0) {
        bots.forEach((bot, seat) => bot.observeTrick(game, seat, game.state.lastTrick));
      }
    }

    observations.forEach(observed => {
      expect(observed).to.have.length(10);
      expect(new Set(observed).size).to.equal(10);
      expect(observed).to.eql(game.state.tricks);
      expect(observed[9]).to.equal(game.state.lastTrick);
    });
  });


  it('should retain memory for a void observation result', function() {
    const memory = { seen: [] };

    expect(withMemory(undefined, memory)).to.eql({ value: undefined, memory });
  });


  it('should observe the final trick when a Null game ends early', function() {
    const game = new Game();
    const observations = [ [], [], [] ];
    const bots = observations.map(observed => {
      const strategy = new DefaultStrategy();

      strategy.observeTrick = (context, trick) => {
        observed.push(trick);
      };

      return new Automa(strategy);
    });

    game.next('start');
    game.next('pass', 2);
    game.next('bid', 0, 18);
    game.next('pass', 1);

    // The declarer must take the first trick, ending the Null game.
    game.state.hands = [ [ '♣A' ], [ '♣7' ], [ '♣8' ] ];
    let next = game.next('declare', 0, { suit: Null });

    while (next[0] !== 'end') {
      const [ step, player ] = next;
      const [ action, ...args ] = bots[player].next(game, step, player);

      next = game.next(action, player, ...args);

      if (action === 'play-card' && game.state.currentTrick.length === 0) {
        bots.forEach((bot, seat) => bot.observeTrick(game, seat, game.state.lastTrick));
      }
    }

    expect(game.state.tricks).to.have.length(1);
    observations.forEach(observed => {
      expect(observed).to.eql([ game.state.lastTrick ]);
    });
  });

});
