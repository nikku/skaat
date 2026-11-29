import {
  Automa,
  Game,
  Win,
  DefaultStrategy,
  Ramsch,
  Schieberamsch
} from '../../src/index.js';

import { expect } from '../chai.js';


describe('Automa', function() {

  let wins = 0;
  let passes = 0;
  let losses = 0;

  after(() => {
    console.log('Results (W/L/P): %s %s %s', wins / 1000, losses / 1000, passes / 1000);
  });


  it('should play game', function() {

    for (let i = 0; i < 1000; i++) {

      // given
      const game = new Game({ verbose: false });
      const automas = [
        new Automa(),
        new Automa(),
        new Automa()
      ];

      let action = 'start';
      let player = null;
      let args = [];

      // when
      while (action) {
        const { request, observations } = game.next(action, player, ...args);
        for (const [ observation, recipient ] of observations) {
          automas[recipient].observe(observation, recipient);
        }

        const [ step, actor ] = request;

        if (step === 'end') {
          if (game.state.result.outcome === Win) {
            wins++;
          } else {
            losses++;
          }

          break;
        }

        if (actor === null) {
          expect(step).to.equal('ask-declare');
          passes++;
          break;
        }

        [ action, ...args ] = automas[actor].next(game, step, actor);
        player = actor;
      }

      // then
      if (game.getResult()) {
        expect(game.getResult().points).to.have.length(3);
      } else {
        expect(game.state.player).to.equal(null);
      }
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
        const events = [ [], [], [] ];
        class Strategy extends DefaultStrategy {
          chooseBid() {
            return /** @type {['pass']} */ ([ 'pass' ]);
          }

          observeBid(context, observation) {
            events[context.player].push(observation.action);
          }

          observeSkat(context, observation) {
            events[context.player].push(observation.action);
          }

          observeDeclaration(context, declaration) {
            expect(declaration).to.eql({ player: null, suit, modifiers: 0 });
            events[context.player].push('declare');
          }

          observeTrick(context, trick) {
            expect(trick).to.have.length(3);
            events[context.player].push('trick');
          }
        }
        const game = new Game();
        const bots = [ 0, 1, 2 ].map(() => new Automa(new Strategy()));

        function submit(action, actor = null, ...args) {
          const { request, observations } = game.next(action, actor, ...args);
          for (const [ observation, player ] of observations) {
            bots[player].observe(observation, player);
          }
          return request;
        }

        // when
        let [ request, player ] = submit('start');

        while (request !== 'end') {
          let decision;

          if (player === null) {
            if (request !== 'ask-declare') {
              throw new Error(`Unhandled controller request: ${request}`);
            }

            decision = [ 'declare', { suit } ];
          } else {
            decision = bots[player].next(game, request, player);
          }

          const [ action, ...args ] = decision;
          [ request, player ] = submit(action, player, ...args);
        }

        // then
        const expected = [
          'pass', 'pass', 'pass',
          'declare',
          ...exchange,
          ...Array(10).fill('trick')
        ];
        events.forEach(observed => expect(observed).to.eql(expected));
        expect(game.state.hands.flat()).to.have.length(0);
        expect(game.getResult()).to.exist;
      });
    });
  }

});
