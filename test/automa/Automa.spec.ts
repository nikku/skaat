import {
  Automa,
  Clubs,
  DefaultStrategy,
  Game
} from '../..';

import type { DeclaredGame, State } from '../../dist/types';
import type {
  Strategy,
  Memory,
  EvaluatedHand,
  EvaluationContext,
  EvaluateHandContext,
  DropSkatContext,
  ChooseCardContext,
  ObserveTrickContext,
  StrategyReturnValue
} from '../..';

const strategy: Strategy = new DefaultStrategy();
const bot = new Automa(strategy, { seenCards: [] });
const defaultBot = new Automa();
const game = new Game();
const declaration: DeclaredGame = { suit: Clubs, modifiers: 0, jacks: 1 };
const tricks: State['tricksByPlayer'] = [];

const customStrategy: Strategy = {
  evaluateHand(context: EvaluateHandContext, hand) {
    const bid: number | null = context.bid;
    const pickedSkat: boolean = context.pickedSkat;
    const phase: 'bid' | 'ack' | 'declare' | 'discard' = context.phase;
    const evaluation: EvaluatedHand = { suit: Clubs, modifiers: 0, value: 24 };
    const result: StrategyReturnValue<EvaluatedHand> = {
      value: evaluation,
      memory: { bid, pickedSkat, phase }
    };

    return result;
  },
  dropSkat(context: DropSkatContext, hand) {
    const evaluationContext: EvaluationContext = context;

    return [ hand[0], hand[1] ];
  },
  chooseCard(context: ChooseCardContext, hand, trick) {
    return hand[0];
  },
  observeTrick(context: ObserveTrickContext, trick) {
    const memory: Memory = { seen: trick.map(play => play[1]) };

    return { value: undefined, memory };
  }
};

new Automa(customStrategy);
bot.next(game, 'ask-bid', 0);
bot.observeTrick(game, 0, [ [ 0, '♣7' ], [ 1, '♣8' ], [ 2, '♣9' ] ]);
bot.reset();
defaultBot.reset();
