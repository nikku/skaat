import {
  Game,
  Schieberamsch
} from '..';

import type { Suit, Transition } from '..';

const game = new Game();

const transition: Transition = game.next('foo');
const { request: [ step, player ], observations } = transition;

game.next('bar', 1, true);

const suit: Suit = Schieberamsch;
game.next('declare', null, { suit });
