# skaat

[![CI](https://github.com/nikku/skaat/actions/workflows/CI.yml/badge.svg)](https://github.com/nikku/skaat/actions/workflows/CI.yml)

A [Skat](https://en.wikipedia.org/wiki/Skat_%28card_game%29) game loop.

Can be embedded to build a [fully featured Skat application](https://nikku.github.io/skaat-app/).


## Installation

```
npm install skaat
```


## Usage

```javascript
import { Game, Clubs } from 'skaat';

const game = new Game();

game.next('start'); // [ 'ask-bid', 2 ]
game.next('pass', 2); // [ 'ask-bid', 0 ]
game.next('bid', 0, 24); // [ 'ask-ack', 1 ]
game.next('pass', 1); // [ 'ask-declare', 0 ]
game.next('declare', 0, { suit: Clubs }); // [ 'ask-card', 1 ]

...
```

The game loop enforces the rules of [Skat](https://en.wikipedia.org/wiki/Skat_%28card_game%29) and asks you for input as needed. You can provide input via human players [or bots](./test/automa/Automa.spec.js).


## Bots

You can use `Automa` to translate the game's requests into (scripted) player actions.
Pass a strategy to customize bot decisions.

Create one bot per seat you want to automate and notify all bots when a trick
completes:

```javascript
import { Automa, DefaultStrategy, Game } from 'skaat';

const game = new Game();
const bots = [
  new Automa(new DefaultStrategy()), // replace with your own strategy.
  new Automa(),
  new Automa()
];

let [ step, player ] = game.next('start');

while (step !== 'end') {
  // The host decides what to do when everyone passes.
  if (step === 'ask-declare' && player === null) {
    break;
  }

  const [ action, ...args ] = bots[player].next(game, step, player);

  [ step, player ] = game.next(action, player, ...args);

  if (action === 'play-card' && game.state.currentTrick.length === 0) {
    bots.forEach((bot, seat) => {
      bot.observeTrick(game, seat, game.state.lastTrick);
    });
  }
}
```

Deliver each completed trick exactly once to every bot, before the next decision,
including the final trick before handling game end. Bots are responsible for
remembering played cards; no accumulated history is supplied.

Call `bot.reset()` before reusing a bot for another game.


## Related

* [skaat-app](https://github.com/nikku/skaat-app)
