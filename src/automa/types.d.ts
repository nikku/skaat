import {
  Card,
  ColorSuit,
  Grand,
  GameModifiers,
  ObservedGame,
  Player,
  Suit,
  Trick
} from '../types';

export type EvaluatedHand = Game & {
  /** Maximum bid; below 18 means pass. */
  value: number
};

export type Game = {
  modifiers: GameModifiers,
  suit: Suit
};

export type EvaluationContext = {
  player: Player,
  /** Current bid, or null before bidding starts. */
  bid: number | null
};

export type EvaluateHandContext = EvaluationContext & {
  phase: 'bid' | 'ack' | 'declare' | 'pickup' | 'discard'
};

export type ChooseBidContext = EvaluationContext & {
  phase: 'bid'
};

export type AcknowledgeBidContext = EvaluationContext & {
  phase: 'ack',
  bid: number
};

export type ChooseDeclarationContext = Omit<ChooseSkatContext, 'phase'> & {
  phase: 'declare'
};

export type BidDecision = [ 'bid', number ] | [ 'pass' ];
export type AcknowledgeDecision = [ 'ack' ] | [ 'pass' ];
export type DeclarationDecision = [ 'declare', Game ] | [ 'give-up', Game ];

export type SkatDecision = [ 'pick-skat' ] | [ 'pass-skat' ] | [ 'give-up', Game ];

export type LossGameDecision = [ 'give-up', { suit: ColorSuit | Grand } ];

export type ChooseLossGameContext = EvaluationContext & {
  phase: 'settle-loss',
  /** Game is irrevocably lost; these are engine-valued settlement choices. */
  choices: { suit: ColorSuit | Grand, points: number }[]
};

export type ChooseSkatContext = EvaluationContext & {
  phase: 'pickup',
  game: {
    /** Prospective suit; null while the declarer's game is undecided. */
    suit: Suit | null,
    modifiers: GameModifiers,
    /** Declarer, or null for Ramsch. */
    player: Player | null
  }
};

export type SkatAction = 'pick-skat' | 'put-skat' | 'pass-skat';

export type SkatObservation = {
  player: Player,
  action: SkatAction,
  /** Received or discarded cards, visible only to the acting player. */
  cards?: Card[]
};

export type DropSkatContext = Omit<ChooseSkatContext, 'phase'> & {
  phase: 'discard'
};

export type ChooseCardContext = {
  game: ObservedGame,
  player: Player
};

export type ObserveTrickContext = ChooseCardContext;

export type ObserveBidContext = {
  /** Observing player. */
  player: Player
};

export type BidObservation = {
  /** Acting player. */
  player: Player,
  action: 'bid' | 'ack' | 'pass',
  /** Offered/acknowledged bid, or the current bid when passing. */
  bid: number | null
};

export type ObserveDeclarationContext = ObserveBidContext;

/** Accepted declaration, including engine-managed modifiers such as Hand. */
export type DeclarationObservation = ObservedGame;

/**
 * Treat inputs as read-only. Decisions must be legal and leave persistent state unchanged.
 * Observation hooks receive accepted events; strategies may remember them.
 */
export interface Strategy {

  /**
   * Return a legal bid (jumps allowed) or pass.
   */
  chooseBid(context: ChooseBidContext, hand: Card[]): BidDecision;

  acknowledgeBid(context: AcknowledgeBidContext, hand: Card[]): AcknowledgeDecision;

  /**
   * Declare after the pickup decision and any discard are complete.
   * Do not declare Hand; the engine tracks it from the pickup decision.
   */
  chooseDeclaration(context: ChooseDeclarationContext, hand: Card[]): DeclarationDecision;

  /** Required when an overbid Null declaration reaches loss settlement. */
  chooseLossGame?(context: ChooseLossGameContext, hand: Card[]): LossGameDecision;

  /** Decide whether pickup improves the prospective game, without seeing the skat. */
  chooseSkat(context: ChooseSkatContext, hand: Card[]): SkatDecision;

  /**
   * Return two distinct cards from the hand to discard.
   */
  dropSkat(context: DropSkatContext, hand: Card[]): [ Card, Card ];

  chooseCard(context: ChooseCardContext, hand: Card[], trick: Trick): Card;

  /**
   * Observe accepted auction actions, including own actions and actions after passing.
   */
  observeBid(context: ObserveBidContext, observation: BidObservation): void;

  /** Observe the accepted declaration before the first card is played. */
  observeDeclaration(context: ObserveDeclarationContext, observation: DeclarationObservation): void;

  /** Observe an accepted skat action; only its actor sees the exchanged cards. */
  observeSkat?(context: ObserveBidContext, observation: SkatObservation): void;

  /** Observe a completed trick, including the final trick. */
  observeTrick(context: ObserveTrickContext, trick: Trick): void;

  /** Clear per-game state before another deal; preserve learned state across games. */
  reset(): void;
}
