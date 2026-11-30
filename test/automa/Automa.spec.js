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
        const bots = events.map(observations => new Automa(new DeclarerStrategy(observations)));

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
        const bots = events.map(observations => new Automa(new FollowingStrategy(observations)));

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
        const bots = events.map(observations => new Automa(new RecordingStrategy(observations)));

        // when
        const request = runController(game, bots);

        // then
        expect(request).to.eql([ 'ask-declare', null ]);
        events.forEach(observations => expect(observations).to.eql([ 'pass', 'pass', 'pass' ]));
        expect(game.getResult()).not.to.exist;
        expect(game.state.player).to.equal(null);
      });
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
          const bots = events.map(observations => new Automa(new RecordingStrategy(observations)));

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
        const bots = [ new Automa(), new Automa(), new Automa() ];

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
      bots[player].observe(observation, player);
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
      [ action, ...args ] = bots[player].next(game, step, player);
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
