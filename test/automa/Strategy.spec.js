import { expect } from '../chai.js';

import {
  Automa,
  Clubs,
  DefaultStrategy,
  Game,
  Hand,
  NoModifiers,
  Null,
  Overt
} from '../../src/index.js';


describe('bot strategies', function() {

  /** @return {import('../../src/automa/types').Strategy} */
  function createStrategy() {
    return {
      chooseBid: () => [ 'pass' ],
      acknowledgeBid: () => [ 'pass' ],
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
    const next = game.next(action, player, ...args);

    if (action === 'bid' || action === 'ack' || action === 'pass') {
      const observation = {
        player,
        action,
        bid: game.state.bidding.bid || null
      };

      bots.forEach((bot, seat) => bot.observeBid(seat, observation));
    }

    if (action === 'play-card' && game.state.currentTrick.length === 0) {
      bots.forEach((bot, seat) => bot.observeTrick(game, seat, game.state.lastTrick));
    }

    if (action === 'declare') {
      bots.forEach((bot, seat) => bot.observeDeclaration(game, seat));
    }

    return next;
  }


  it('should allow bidding jumps without hand evaluation or adapter memory', function() {
    const game = createGame();
    const strategy = createStrategy();

    strategy.chooseBid = (context, hand) => {
      expect(context).to.eql({ player: 0, phase: 'bid', bid: 18 });
      expect(hand).to.equal(game.state.hands[0]);

      return [ 'bid', 48 ];
    };

    expect(strategy).not.to.have.property('evaluateHand');
    expect(new Automa(strategy).next(game, 'ask-bid', 0)).to.eql([ 'bid', 48 ]);
  });


  it('should forward acknowledgement and declaration choices unchanged', function() {
    const game = createGame();
    const strategy = createStrategy();

    strategy.acknowledgeBid = (context, hand) => {
      expect(context).to.eql({ player: 0, phase: 'ack', bid: 18 });
      expect(hand).to.equal(game.state.hands[0]);

      return [ 'ack' ];
    };
    strategy.chooseDeclaration = () => [ 'declare', { suit: Null, modifiers: Overt } ];
    const bot = new Automa(strategy);

    expect(bot.next(game, 'ask-ack', 0)).to.eql([ 'ack' ]);
    expect(bot.next(game, 'ask-declare', 0)).to.eql([
      'declare', { suit: Null, modifiers: Overt }
    ]);
  });


  it('should allow passing without hand evaluation', function() {
    const bot = new Automa(createStrategy());
    const game = createGame();

    expect(bot.next(game, 'ask-bid', 0)).to.eql([ 'pass' ]);
    expect(bot.next(game, 'ask-ack', 0)).to.eql([ 'pass' ]);
  });


  it('should not remember a proposed pickup that the engine rejects', function() {
    const game = new Game();
    const strategy = new DefaultStrategy();

    strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 24 });
    const bot = new Automa(strategy);

    game.next('start');
    game.next('pass', 2);
    game.next('bid', 0, 24);
    game.next('pass', 1);
    const [ pickup ] = bot.next(game, 'ask-declare', 0);

    expect(pickup).to.equal('pick-skat');
    expect(() => game.next(pickup, 1)).to.throw('unexpected actor');
    expect(bot.next(game, 'ask-declare', 0)).to.eql([ 'pick-skat' ]);

    game.next(pickup, 0);
    const [ discard, cards ] = bot.next(game, 'ask-skat', 0);

    game.next(discard, 0, cards);

    expect(bot.next(game, 'ask-declare', 0)).to.eql([
      'declare', { suit: Clubs, modifiers: NoModifiers }
    ]);
    expect(strategy).not.to.have.property('pickedSkat');
  });


  it('should allow repeated skat exchanges before declaration', function() {
    const game = new Game();
    const strategy = createStrategy();
    const contexts = [];

    strategy.chooseDeclaration = (context) => {
      contexts.push(context);

      return [ 'pick-skat' ];
    };
    const bot = new Automa(strategy);

    game.next('start');
    game.next('pass', 2);
    game.next('bid', 0, 48);
    game.next('pass', 1);

    for (let i = 0; i < 2; i++) {
      const [ pickup ] = bot.next(game, 'ask-declare', 0);

      expect(game.next(pickup, 0)).to.eql([ 'ask-skat', 0 ]);
      expect(game.state.hands[0]).to.have.length(12);
      const [ discard, cards ] = bot.next(game, 'ask-skat', 0);

      expect(game.next(discard, 0, cards)).to.eql([ 'ask-declare', 0 ]);
      expect(game.state.hands[0]).to.have.length(10);
      expect(() => game.next(discard, 0, cards)).to.throw('no transition');
    }

    expect(contexts[0]).to.eql({ player: 0, phase: 'declare', bid: 48, pickedSkat: false });
    expect(contexts[1]).to.include({ player: 0, phase: 'declare', bid: 48, pickedSkat: true });
    expect(contexts[1].skat).to.have.length(2);

    strategy.chooseDeclaration = () => [ 'declare', { suit: Clubs, modifiers: NoModifiers } ];
    const [ declare, declaration ] = bot.next(game, 'ask-declare', 0);

    expect(game.next(declare, 0, declaration)).to.eql([ 'ask-card', 1 ]);
  });


  it('should leave Hand enforcement to the engine', function() {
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
    const [ action, declaration ] = bot.next(game, 'ask-declare', 0);

    expect(() => game.next(action, 0, declaration)).to.throw('cannot declare Hand');
    expect(game.state.game.modifiers & Hand).to.equal(0);
  });


  it('should hide the skat until pickup and from other players', function() {
    const game = createGame();
    const strategy = createStrategy();
    const declarations = [];
    const plays = [];

    strategy.chooseDeclaration = (context) => {
      declarations.push(context);

      return [ 'pick-skat' ];
    };
    strategy.chooseCard = (context, hand) => {
      plays.push(context);

      return hand[0];
    };
    const bot = new Automa(strategy);

    bot.next(game, 'ask-declare', 0);
    bot.next(game, 'ask-card', 0);
    game.state.game.modifiers = NoModifiers;
    bot.next(game, 'ask-declare', 0);
    bot.next(game, 'ask-card', 0);
    game.state.hands[1] = [ '♠7' ];
    bot.next(game, 'ask-card', 1);

    expect(declarations[0]).not.to.have.property('skat');
    expect(declarations[1].skat).to.equal(game.state.skat);
    expect(plays[0]).not.to.have.property('skat');
    expect(plays[1].skat).to.equal(game.state.skat);
    expect(plays[2]).not.to.have.property('skat');
    plays.forEach(context => {
      expect(context).not.to.have.property('hands');
      expect(context).not.to.have.property('memory');
    });
  });


  it('should pass the current hand and trick to card selection', function() {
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

    expect(new Automa(strategy).next(game, 'ask-card', 0)).to.eql([ 'play-card', '♣7' ]);
    expect(new Automa().next(game, 'ask-card', 0)).to.eql([ 'play-card', '♣7' ]);
  });


  it('should keep hand evaluation as a default-strategy helper', function() {
    const game = createGame();
    const strategy = new DefaultStrategy();
    const contexts = [];

    strategy.evaluateHand = (context, hand) => {
      contexts.push(context);
      expect(hand).to.equal(game.state.hands[0]);

      return { suit: Clubs, modifiers: NoModifiers, value: 24 };
    };
    const bot = new Automa(strategy);

    expect(bot.next(game, 'ask-bid', 0)).to.eql([ 'bid', 20 ]);
    expect(bot.next(game, 'ask-ack', 0)).to.eql([ 'ack' ]);
    game.state.bidding = {};
    expect(bot.next(game, 'ask-bid', 0)).to.eql([ 'bid', 18 ]);
    game.state.hands[0] = [ '♦7', '♦8', '♣A' ];
    const [ action, cards ] = bot.next(game, 'ask-skat', 0);

    expect(action).to.equal('put-skat');
    expect(cards).to.have.members([ '♦7', '♦8' ]);
    expect(contexts.map(context => context.phase)).to.eql([ 'bid', 'ack', 'bid', 'discard' ]);
    expect(contexts[2].bid).to.equal(null);
  });


  it('should discard distinct cards without changing the hand', function() {
    const strategy = new DefaultStrategy();
    const random = Math.random;
    const hand = /** @type {import('../../src/types').Card[]} */ ([ '♦7', '♦8', '♣A' ]);

    strategy.evaluateHand = () => ({ suit: Clubs, modifiers: NoModifiers, value: 24 });
    Math.random = () => 0;

    try {
      expect(strategy.dropSkat({ player: 0, phase: 'discard', bid: 18 }, hand)).to.eql([ '♦7', '♦8' ]);
      expect(hand).to.eql([ '♦7', '♦8', '♣A' ]);
    } finally {
      Math.random = random;
    }
  });


  it('should discard two cards even when only one non-trump is available', function() {
    const strategy = new DefaultStrategy();
    const hand = /** @type {import('../../src/types').Card[]} */ ([
      '♣J', '♠J', '♥J', '♦J', '♣A', '♣10', '♣K', '♣Q', '♣9', '♣8', '♣7', '♦7'
    ]);
    const skat = strategy.dropSkat({ player: 0, phase: 'discard', bid: 18 }, hand);

    expect(skat).to.have.length(2);
    expect(new Set(skat).size).to.equal(2);
    expect(skat).to.include('♦7');
    expect(skat.every(card => hand.includes(card))).to.be.true;
    expect(hand).to.have.length(12);
  });


  it('should discard two cards in Null even without two point cards', function() {
    const strategy = new DefaultStrategy();
    const hand = /** @type {import('../../src/types').Card[]} */ ([
      '♣7', '♣8', '♣9', '♠7', '♠8', '♠9', '♥7', '♥8', '♥9', '♦7', '♦8', '♦9'
    ]);
    const skat = strategy.dropSkat({ player: 0, phase: 'discard', bid: 18 }, hand);

    expect(skat).to.have.length(2);
    expect(new Set(skat).size).to.equal(2);
    expect(skat.every(card => hand.includes(card))).to.be.true;
    expect(hand).to.have.length(12);
  });


  it('should notify all bots of accepted auction actions, including bots that passed', function() {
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
    act(game, bots, 'pass', 2);
    act(game, bots, 'bid', 0, 24);
    act(game, bots, 'ack', 1);
    act(game, bots, 'bid', 0, 30);
    expect(act(game, bots, 'pass', 1)).to.eql([ 'ask-declare', 0 ]);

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
    const [ bid, invalidAmount ] = bot.next(game, 'ask-bid', 0);

    expect(heard).to.eql(before);
    expect(() => act(game, bots, bid, 0, invalidAmount)).to.throw('expected bid >= 18');
    expect(heard).to.eql(before);
    amount = 48;
    const [ retry, validAmount ] = bot.next(game, 'ask-bid', 0);

    act(game, bots, retry, 0, validAmount);
    expect(heard).to.eql([ ...before, { player: 0, action: 'bid', bid: 48 } ]);
  });


  it('should observe accepted declarations for every bot before the first card', function() {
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

    // An invalid declaration produces no observation or strategy-state update.
    expect(() => act(game, bots, 'declare', 0, { suit: Clubs, modifiers: Hand }))
      .to.throw('cannot declare Hand');
    expect(plans).to.eql([ [], [], [] ]);

    expect(act(game, bots, 'declare', 0, { suit: Clubs })).to.eql([ 'ask-card', 1 ]);
    plans.forEach(declarations => {
      expect(declarations).to.eql([ { player: 0, suit: Clubs, modifiers: Hand } ]);
    });
    expect(bots[1].next(game, 'ask-card', 1)[0]).to.equal('play-card');
  });


  it('should observe that Hand no longer applies after an accepted skat exchange', function() {
    const game = new Game();
    const declarations = [];
    const strategy = createStrategy();

    strategy.observeDeclaration = (context, observation) => declarations.push(observation);
    const bots = [ new Automa(strategy), new Automa(), new Automa() ];

    game.next('start');
    act(game, bots, 'pass', 2);
    act(game, bots, 'bid', 0, 24);
    act(game, bots, 'pass', 1);
    act(game, bots, 'pick-skat', 0);
    act(game, bots, 'put-skat', 0, game.state.hands[0].slice(0, 2));
    act(game, bots, 'declare', 0, { suit: Clubs });

    expect(declarations).to.eql([ { player: 0, suit: Clubs, modifiers: NoModifiers } ]);
  });


  it('should make accepted observations available to subsequent decisions and reset strategy state', function() {
    const game = createGame();
    let heard = [];
    let seen = [];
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
    const bot = new Automa(strategy);

    bot.observeBid(0, { player: 1, action: 'bid', bid: 24 });
    bot.observeTrick(game, 0, [ [ 0, '♦7' ], [ 1, '♦8' ], [ 2, '♦9' ] ]);
    expect(bot.next(game, 'ask-card', 0)).to.eql([ 'play-card', '♣7' ]);
    bot.reset();
    expect(heard).to.eql([]);
    expect(seen).to.eql([]);
  });


  it('should keep state isolated between strategy instances', function() {
    const heard = [ [], [] ];
    const bots = heard.map(observations => {
      const strategy = createStrategy();

      strategy.observeBid = (context, observation) => observations.push(observation);

      return new Automa(strategy);
    });

    bots[0].observeBid(0, { player: 2, action: 'bid', bid: 24 });

    expect(heard[0]).to.have.length(1);
    expect(heard[1]).to.eql([]);
  });


  it('should observe all passes even when no game is declared', function() {
    const game = new Game();
    const heard = [];
    const strategy = createStrategy();

    strategy.observeBid = (context, observation) => heard.push(observation);
    const bots = [ new Automa(strategy), new Automa(), new Automa() ];
    let next = game.next('start');

    while (next[0] === 'ask-bid') {
      next = act(game, bots, 'pass', next[1]);
    }

    expect(next).to.eql([ 'ask-declare', null ]);
    expect(heard).to.have.length(3);
    expect(heard.every(observation => observation.action === 'pass' && observation.bid === null)).to.be.true;
  });


  it('should deliver completed tricks to every bot, including the final trick', function() {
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
    let next = act(game, bots, 'declare', 0, { suit: Clubs });

    while (next[0] !== 'end') {
      const [ step, player ] = next;
      const [ action, ...args ] = bots[player].next(game, step, player);

      next = act(game, bots, action, player, ...args);
    }

    seen.forEach(tricks => {
      expect(tricks).to.have.length(10);
      expect(new Set(tricks).size).to.equal(10);
      expect(tricks).to.eql(game.state.tricks);
    });
  });


  it('should observe the final trick when a Null game ends early', function() {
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
    game.state.hands = [ [ '♣A' ], [ '♣7' ], [ '♣8' ] ];
    let next = act(game, bots, 'declare', 0, { suit: Null });

    while (next[0] !== 'end') {
      const [ step, player ] = next;
      const [ action, ...args ] = bots[player].next(game, step, player);

      next = act(game, bots, action, player, ...args);
    }

    expect(game.state.tricks).to.have.length(1);
    seen.forEach(tricks => expect(tricks).to.eql([ game.state.lastTrick ]));
  });

});
