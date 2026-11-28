import {
  Automa,
  Game,
  Win
} from '../../src/index.js';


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

      let next = game.next('start');

      while (next) {

        const [ step, player ] = next;

        if (step === 'end') {
          if (game.state.result.outcome === Win) {
            wins++;
          } else {
            losses++;
          }

          break;
        }

        if (step === 'ask-declare' && player === null) {
          passes++;
          break;
        }

        const automa = automas[player];

        const [ state, ...args ] = automa.next(game, step, player);

        next = game.next(state, player, ...args);

        if (state === 'bid' || state === 'ack' || state === 'pass') {
          const observation = { player, action: state, bid: game.state.bidding.bid || null };

          automas.forEach((bot, seat) => bot.observeBid(seat, observation));
        }

        if (state === 'declare') {
          automas.forEach((bot, seat) => bot.observeDeclaration(game, seat));
        }

        if (state === 'play-card' && game.state.currentTrick.length === 0) {
          automas.forEach((bot, seat) => {
            bot.observeTrick(game, seat, game.state.lastTrick);
          });
        }
      }
    }
  });

});
