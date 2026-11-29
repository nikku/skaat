import {
  Automa,
  Game,
  Win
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


});
