import {
  Automa,
  Clubs,
  DefaultStrategy,
  Game
} from '../..';

import type { DeclaredGame, State, Trick } from '../../dist/types';
import type {
  Strategy,
  EvaluationContext,
  ChooseBidContext,
  AcknowledgeBidContext,
  ChooseDeclarationContext,
  BidDecision,
  AcknowledgeDecision,
  DeclarationDecision,
  DropSkatContext,
  ChooseCardContext,
  ObserveTrickContext,
  ObserveBidContext,
  BidObservation,
  ObserveDeclarationContext,
  DeclarationObservation
} from '../..';

const strategy: Strategy = new DefaultStrategy();
const bot = new Automa(strategy);
const defaultBot = new Automa();
const game = new Game();
const declaration: DeclaredGame = { suit: Clubs, modifiers: 0, jacks: 1 };
const tricks: State['tricksByPlayer'] = [];

let heard: BidObservation[] = [];
let seen: Trick[] = [];
let declared: DeclarationObservation | null = null;

const customStrategy: Strategy = {
  chooseBid(context: ChooseBidContext, hand): BidDecision {
    const bid: number | null = context.bid;
    const phase: 'bid' = context.phase;

    return [ 'bid', 30 ];
  },
  acknowledgeBid(context: AcknowledgeBidContext, hand): AcknowledgeDecision {
    const bid: number = context.bid;

    return [ 'pass' ];
  },
  chooseDeclaration(context: ChooseDeclarationContext, hand): DeclarationDecision {
    return context.pickedSkat
      ? [ 'declare', { suit: Clubs, modifiers: 0 } ]
      : [ 'pick-skat' ];
  },
  dropSkat(context: DropSkatContext, hand) {
    const evaluationContext: EvaluationContext = context;

    return [ hand[0], hand[1] ];
  },
  chooseCard(context: ChooseCardContext, hand, trick) {
    return hand[0];
  },
  observeBid(context: ObserveBidContext, observation: BidObservation) {
    heard.push(observation);
  },
  observeTrick(context: ObserveTrickContext, trick) {
    seen.push(trick);
  },
  observeDeclaration(context: ObserveDeclarationContext, observation: DeclarationObservation) {
    declared = observation;
  },
  reset() {
    heard = [];
    seen = [];
    declared = null;
  }
};

new Automa(customStrategy);
bot.next(game, 'ask-bid', 0);
bot.observeBid(0, { player: 1, action: 'bid', bid: 24 });
bot.observeDeclaration(game, 0);
bot.observeTrick(game, 0, [ [ 0, '♣7' ], [ 1, '♣8' ], [ 2, '♣9' ] ]);
bot.reset();
defaultBot.reset();

// @ts-expect-error State belongs to the strategy, not the adapter.
new Automa(strategy, {});
