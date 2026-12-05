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

## Game loop

An outside controller is responsible to run the game loop. Intially it assigns
seats to players. For every round it re-seats players, starts a fresh `Game` and forwards actions between players and the game loop.

Advancing the game yields both observations for players to share as well as the
requested next thing to do for the loop or a player:

```javascript
// player <0> declares { suit: Clubs }
const {
  request,
  observations
} = game.next('declare', 0, { suit: Clubs });

// game loop provides observation to players:
// player <0> declared { suit: Clubs } game
//
// it also asks player <1> for a card
//
// {
//   request: [ 'ask-card', 1 ],
//   observations: [
//     [ 1, { type: 'declare', actor: 0, game } ]
//   ]
// }
```

The game ends when the loop declares `[ 'end' ]`, or when the loop is asked to
declare a game after all pass (`[ 'ask-declare', null ]`) and declines.

### Initialize from an existing position

Pass the game data and its pending request from the same action boundary:

```javascript
const original = new Game();
const { request } = original.next('start');

const continued = new Game({}, {
  state: original.state,
  request
});

continued.next('pass', request[1]);
```

* `state` is Game's data, including hands, auction and trick history.
* `request` is `[ step, actor ]`, exactly as returned by `Game.next()`.
  Actor `0` is a player; `null` identifies the controller.
* The state machine consumes the same request tuple.

Without initialization, the request starts at `[ 'initial', null ]`. The cursor
values are read at construction; Game retains the supplied data by reference.
Initialization neither deals again nor replays actions/observations. Supply
mutually consistent data and request; this is not full saved-game validation.

## Bots

An `Automa` implements a bot - a computer controlled character that occupies a
given player slot. It must be initialized with the player slot it occupies at
construction time or during reset. It can wrap a [strategy](./src/automa/types.d.ts) that the player adheres to.

A all-bot powered [game loop](#game-loop) could look like shown below:

```javascript
import { Automa, Game, Ramsch } from 'skaat';

// players on the table, in order of seating
const bots = [ new Automa(), new Automa(), new Automa() ];

function playGame(bots) {

  const game = new Game();

  // assign bots to their seat
  bots.forEach((bot, seat) => bot.reset(seat));

  // submit the next action against the game.
  //
  // return instructions to be handled by
  // players / controller next
  function submit(action, actor = null, ...args) {

    // advance game
    const {
      request,
      observations
    } = game.next(action, actor, ...args);

    // share observations with their respective players
    // to support local learning
    for (const [ observation, player ] of observations) {
      bots[player].observe(observation);
    }

    // return player/controller instructions
    // to be processed next
    return request;
  }

  let [ step, player ] = submit('start');

  while (step !== 'end') {
    let nextAction, args;

    if (player === null) {

      // everyone passes - controler decides how to handle
      // either by breaking the loop (next game) *or* declaring Ramsch

      // declare Ramsch after all pass
      [ nextAction, ...args ] = [ 'declare', { suit: Ramsch } ];
    } else {

      // current player handles the action
      [ nextAction, ...args ] = bots[player].next(game, step);
    }

    // who should do what, next?
    [ step, player ] = submit(nextAction, player, ...args);
  }

  return game.getResult(); // undefined when all-pass is skipped
}

// how many games to play
const numRounds = 10;

for (let round = 0; round < numRounds; round++) {

  // re-seat players before every round
  const seatedBots = bots.map((_, seat) => bots[(seat + round) % bots.length]);

  console.log('Game %s results', round, playGame(seatedBots));
}
```


## Related

* [skaat-app](https://github.com/nikku/skaat-app)
