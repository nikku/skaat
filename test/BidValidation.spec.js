import { expect } from './chai.js';

import { Game } from '../src/index.js';


describe('bid validation', function() {

  for (const bid of [ Infinity, -Infinity, NaN ]) {

    it(`should reject nonfinite bid <${bid}> without changing state`, function() {

      // given
      const game = new Game();
      game.next('start');
      const before = game.state;
      const snapshot = JSON.stringify(before);

      // when
      const submit = () => game.next('bid', 2, bid);

      // then
      expect(submit).to.throw('expected integral bid');
      expect(game.state).to.equal(before);
      expect(JSON.stringify(game.state)).to.equal(snapshot);
      expect(game.next('bid', 2, 18).request).to.eql([ 'ask-ack', 1 ]);
    });
  }
});
