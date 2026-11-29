import {
  Game
} from '..';

import type { Transition } from '..';

const game = new Game();

const transition: Transition = game.next('foo');
const { request: [ step, player ], observations } = transition;

game.next('bar', 1, true);

