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

game.next('start'); // { request: [ 'ask-bid', 2 ] }
game.next('pass', 2); // { request: [ 'ask-bid', 0 ] }
game.next('bid', 0, 24); // { request: [ 'ask-ack', 1 ] }
game.next('pass', 1); // { request: [ 'ask-pick-skat', 0 ] }
game.next('pass-skat', 0); // { request: [ 'ask-declare', 0 ] }
game.next('declare', 0, { suit: Clubs }); // { request: [ 'ask-card', 1 ] }

...
```

The engine enforces the rules and returns `{ request, observations }`.
Route `request` (`[ step, player ]`) to the requested player and deliver the
addressed observations before their next decision. `game.state` includes private
cards; do not expose it as a player view.

After all-pass, `[ 'ask-declare', null ]` leaves the controller to stop or declare
`{ suit: Ramsch }` or `{ suit: Schieberamsch }`.


## Bots

`Automa` adapts requests and accepted actions to a
[strategy](./src/automa/types.d.ts). The controller owns execution and delivery:

```javascript
import { Automa, Game, Schieberamsch } from 'skaat';

const game = new Game();
const bots = [ new Automa(), new Automa(), new Automa() ];

function submit(action, actor = null, ...args) {
  const { request, observations } = game.next(action, actor, ...args);
  for (const [ observation, player ] of observations) {
    bots[player].observe(observation, player);
  }
  return request;
}

let [ request, player ] = submit('start');

while (request !== 'end') {
  let decision;

  if (player === null) {
    // Controller policy: play Schieberamsch after all-pass.
    decision = [ 'declare', { suit: Schieberamsch } ];
  } else {
    decision = bots[player].next(game, request, player);
  }

  const [ action, ...args ] = decision;
  [ request, player ] = submit(action, player, ...args);
}

console.log(game.getResult());
```

Use one strategy instance per player and call `bot.reset()` before another deal.


## Related

* [skaat-app](https://github.com/nikku/skaat-app)
