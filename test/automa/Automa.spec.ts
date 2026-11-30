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
  ChooseSkatContext,
  SkatDecision,
  SkatObservation,
  DropSkatContext,
  ChooseCardContext,
  ObserveTrickContext,
  ObserveBidContext,
  BidObservation,
  ObserveDeclarationContext,
  DeclarationObservation
} from '../..';

const strategy: Strategy = new DefaultStrategy();
const bot = new Automa({ player: 0, strategy });
const defaultBot = new Automa({ player: 1 });
const game = new Game();
const declaration: DeclaredGame = { suit: Clubs, modifiers: 0, matadors: 1 };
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
    return [ 'declare', { suit: Clubs, modifiers: 0 } ];
  },
  chooseSkat(context: ChooseSkatContext, hand): SkatDecision {
    const evaluationContext: EvaluationContext = context;

    return [ 'pick-skat' ];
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
  observeSkat(context: ObserveBidContext, observation: SkatObservation) {
  },
  reset() {
    heard = [];
    seen = [];
    declared = null;
  }
};

new Automa({ player: 2, strategy: customStrategy });
new Automa({ strategy: customStrategy }).reset(2);
new Automa({}).reset(0);
new Automa().reset(1);
bot.next(game, 'ask-bid');
bot.observe({ type: 'bid', actor: 1, bid: 24 });
bot.observe({ type: 'declare', actor: null, game: { suit: Clubs, modifiers: 0, player: null } });
bot.reset();
bot.reset(2);
defaultBot.reset();

// @ts-expect-error State belongs to the strategy, not the adapter.
new Automa({ player: 0, strategy, state: {} });

// @ts-expect-error Positional player and strategy arguments are no longer supported.
new Automa(0, strategy);

// @ts-expect-error The strategy must be passed in the options object.
new Automa(strategy);

// @ts-expect-error A configured seat must be a player index.
new Automa({ player: 'forehand' });

// @ts-expect-error Decisions cannot override the bot's player.
bot.next(game, 'ask-bid', 2);

// @ts-expect-error Observation delivery cannot override the bot's player.
bot.observe({ type: 'bid', actor: 1, bid: 24 }, 2);

// @ts-expect-error Seat reassignment requires a player index.
bot.reset('forehand');
