import {
  Automa,
  Game,
  Grand,
  Hand,
  DefaultStrategy,
  Ramsch,
  Schieberamsch,
  isValidTrickCard
} from '../../src/index.js';

import { expect } from '../chai.js';


describe('Automa', function() {

  describe('controller integration', function() {

    let random;

    beforeEach(function() {
      random = Math.random;
      Math.random = () => 0.5;
    });

    afterEach(function() {
      Math.random = random;
    });


    describe('declarer game', function() {

      it('should complete the game after the listener passes', function() {

        // given
        const game = new Game();
        const events = [ [], [], [] ];
        const bots = events.map((observations, player) => new Automa({ player, strategy: new DeclarerStrategy(observations) }));

        // when
        const request = runController(game, bots);

        // then
        expect(request).to.eql([ 'end', null ]);
        events.forEach(observations => expect(observations).to.eql([
          'bid', 'pass', 'pass', 'pass-skat',
          { player: 2, suit: Grand, modifiers: Hand },
          ...Array(10).fill('trick')
        ]));
        expect(game.state.hands.flat()).to.have.length(0);
        expect(game.getResult().player).to.equal(2);
      });


      it('should complete the game after the bidder stops raising', function() {

        // given
        const game = new Game();
        const events = [ [], [], [] ];
        const bots = events.map((observations, player) => new Automa({ player, strategy: new FollowingStrategy(observations) }));

        // when
        const request = runController(game, bots);

        // then
        expect(request).to.eql([ 'end', null ]);
        events.forEach(observations => expect(observations).to.eql([
          'bid', 'ack', 'pass', 'pass', 'pass-skat',
          { player: 1, suit: Grand, modifiers: Hand },
          ...Array(10).fill('trick')
        ]));
        expect(game.state.hands.flat()).to.have.length(0);
        expect(game.getResult().player).to.equal(1);
      });
    });


    describe('all-pass', function() {

      it('should leave the next decision to the controller', function() {

        // given
        const game = new Game();
        const events = [ [], [], [] ];
        const bots = events.map((observations, player) => new Automa({ player, strategy: new RecordingStrategy(observations) }));

        // when
        const request = runController(game, bots);

        // then
        expect(request).to.eql([ 'ask-declare', null ]);
        events.forEach(observations => expect(observations).to.eql([ 'pass', 'pass', 'pass' ]));
        expect(game.getResult()).not.to.exist;
        expect(game.state.player).to.equal(null);
      });
    });


    describe('reusing bots across deals', function() {

      for (const { name, suit, expectedRequest } of [
        { name: 'when all-pass deals are skipped', suit: null, expectedRequest: [ 'ask-declare', null ] },
        { name: 'when all-pass deals become Schieberamsch', suit: Schieberamsch, expectedRequest: [ 'end', null ] }
      ]) {

        describe(name, function() {

          it('should start fresh games with rotated seats and the same learning strategies', function() {

            // given
            const strategies = [ 0, 1, 2 ].map(() => new LearningStrategy([]));
            const bots = strategies.map(strategy => new Automa({ strategy }));
            const requests = [];
            const seats = [ [], [], [] ];
            const memories = [ [], [], [] ];

            // when
            for (let deal = 0; deal < 3; deal++) {
              const seatedBots = bots.map((_, seat) => bots[(seat + deal) % bots.length]);
              seatedBots.forEach((bot, seat) => bot.reset(seat));
              requests.push(runController(new Game(), seatedBots, suit));
              strategies.forEach((strategy, index) => {
                seats[index].push(strategy.seat);
                memories[index].push(strategy.bids.length);
              });
            }

            // then
            expect(requests).to.eql(Array(3).fill(expectedRequest));
            expect(seats).to.eql([ [ 0, 2, 1 ], [ 1, 0, 2 ], [ 2, 1, 0 ] ]);
            expect(memories).to.eql([ [ 3, 3, 3 ], [ 3, 3, 3 ], [ 3, 3, 3 ] ]);
            strategies.forEach(strategy => expect(strategy.learnedBids).to.equal(9));
          });
        });
      }
    });


    for (const { name, suit, exchange } of [
      { name: 'Ramsch', suit: Ramsch, exchange: [] },
      {
        name: 'Schieberamsch',
        suit: Schieberamsch,
        exchange: [ 'pick-skat', 'put-skat', 'pick-skat', 'put-skat', 'pick-skat', 'put-skat' ]
      }
    ]) {

      describe(name, function() {

        it('should run the controller loop through the strategy adapter', function() {

          // given
          const game = new Game();
          const events = [ [], [], [] ];
          const bots = events.map((observations, player) => new Automa({ player, strategy: new RecordingStrategy(observations) }));

          // when
          const request = runController(game, bots, suit);

          // then
          expect(request).to.eql([ 'end', null ]);
          events.forEach(observations => expect(observations).to.eql([
            'pass', 'pass', 'pass',
            { player: null, suit, modifiers: 0 },
            ...exchange,
            ...Array(10).fill('trick')
          ]));
          expect(game.state.hands.flat()).to.have.length(0);
          expect(game.getResult()).to.exist;
        });
      });
    }
  });


  describe('randomized smoke test', function() {

    it('should handle 1,000 deals without invalid actions', function() {

      for (let i = 0; i < 1000; i++) {

        // given
        const game = new Game();
        const bots = [ 0, 1, 2 ].map(player => new Automa({ player }));

        // when
        const request = runController(game, bots);

        // then
        if (game.getResult()) {
          expect(request).to.eql([ 'end', null ]);
          expect(game.getResult().points).to.have.length(3);
        } else {
          expect(request).to.eql([ 'ask-declare', null ]);
          expect(game.state.player).to.equal(null);
        }
      }
    });
  });
});


function runController(game, bots, allPassGame = null) {
  let action = 'start';
  let actor = null;
  let args = [];

  while (action) {
    const { request, observations } = game.next(action, actor, ...args);
    for (const [ observation, player ] of observations) {
      bots[player].observe(observation);
    }
    const [ step, player ] = request;

    if (step === 'end') {
      return request;
    }

    if (player === null) {
      expect(step).to.equal('ask-declare');
      if (allPassGame === null) {
        return request;
      }
      action = 'declare';
      actor = null;
      args = [ { suit: allPassGame } ];
    } else {
      [ action, ...args ] = bots[player].next(game, step);
      actor = player;
    }
  }
}


class RecordingStrategy extends DefaultStrategy {
  constructor(events) {
    super();
    this.events = events;
  }

  /** @return {import('../../src/automa/types').BidDecision} */
  chooseBid(context) {
    return [ 'pass' ];
  }

  observeBid(context, observation) {
    this.events.push(observation.action);
  }

  observeSkat(context, observation) {
    this.events.push(observation.action);
  }

  observeDeclaration(context, declaration) {
    this.events.push(declaration);
  }

  chooseCard(context, hand, trick) {
    return hand.find(card => isValidTrickCard(card, trick, hand, context.game.suit));
  }

  observeTrick(context, trick) {
    expect(trick).to.have.length(3);
    this.events.push('trick');
  }
}


class LearningStrategy extends RecordingStrategy {

  constructor(events) {
    super(events);
    this.bids = [];
    this.learnedBids = 0;
  }

  chooseBid(context) {
    this.seat = context.player;
    return super.chooseBid(context);
  }

  observeBid(context, observation) {
    this.bids.push(observation);
    this.learnedBids++;
    super.observeBid(context, observation);
  }

  reset() {
    this.bids = [];
    this.events = [];
  }
}


class DeclarerStrategy extends RecordingStrategy {

  /** @return {import('../../src/automa/types').BidDecision} */
  chooseBid(context) {
    return context.player === 2 && context.bid === null ? [ 'bid', 18 ] : [ 'pass' ];
  }

  /** @return {import('../../src/automa/types').AcknowledgeDecision} */
  acknowledgeBid() {
    return [ 'pass' ];
  }

  /** @return {import('../../src/automa/types').SkatDecision} */
  chooseSkat() {
    return [ 'pass-skat' ];
  }

  /** @return {import('../../src/automa/types').DeclarationDecision} */
  chooseDeclaration() {
    return [ 'declare', { suit: Grand, modifiers: 0 } ];
  }
}


class FollowingStrategy extends DeclarerStrategy {

  /** @return {import('../../src/automa/types').AcknowledgeDecision} */
  acknowledgeBid() {
    return [ 'ack' ];
  }
}
