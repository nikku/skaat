import {
  Card,
  GameModifiers,
  Player,
  Suit,
  Trick
} from '../types';

export type EvaluatedHand = Game & {
  value: number
};

export type Game = {
  modifiers: GameModifiers,
  suit: Suit
};

export type Memory = Record<string, any>;

export type EvaluationContext = {
  player: Player,
  memory: Memory,
  /** Current bid, or null before bidding starts. */
  bid: number | null,
  /** Whether this bot has picked up the skat. */
  pickedSkat: boolean
};

export type EvaluateHandContext = EvaluationContext & {
  phase: 'bid' | 'ack' | 'declare' | 'discard'
};

export type DropSkatContext = EvaluationContext & {
  phase: 'discard'
};

export type ChooseCardContext = {
  game: {
    suit: Suit,
    modifiers: GameModifiers,
    player: Player
  },
  player: Player,
  memory: Memory
};

export type StrategyReturnValue<T> = T | { value: T, memory: Memory };

export type ObserveTrickContext = ChooseCardContext;

/** Synchronous strategy methods. Treat all inputs as read-only. */
export interface Strategy {

  /**
   * Evaluate a hand for bidding or declaration.
   * `value` is the maximum bid; values below 18 mean pass.
   * `Hand` requests playing without picking up the skat, when still possible.
   */
  evaluateHand(context: EvaluateHandContext, hand: Card[]) : StrategyReturnValue<EvaluatedHand>;

  /**
   * Return two distinct cards from the hand to discard.
   */
  dropSkat(context: DropSkatContext, hand: Card[]): StrategyReturnValue<[ Card, Card ]>;

  /**
   * Return a legal card from the hand, following the current trick.
   */
  chooseCard(context: ChooseCardContext, hand: Card[], trick: Trick): StrategyReturnValue<Card>;

  /**
   * Observe one completed trick, including the final trick of a game.
   * Return undefined to retain memory, or { value: undefined, memory } to replace it.
   */
  observeTrick(context: ObserveTrickContext, trick: Trick): StrategyReturnValue<void>;
}
