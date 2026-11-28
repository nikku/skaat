import {
  Card,
  GameModifiers,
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
  phase: 'bid' | 'ack' | 'declare' | 'discard'
};

export type ChooseBidContext = EvaluationContext & {
  phase: 'bid'
};

export type AcknowledgeBidContext = EvaluationContext & {
  phase: 'ack',
  bid: number
};

export type ChooseDeclarationContext = EvaluationContext & {
  phase: 'declare',
  /** Whether the skat has been picked up, as recorded by the engine. */
  pickedSkat: boolean,
  /** Current skat, only after this player has seen it. */
  skat?: Card[]
};

export type BidDecision = [ 'bid', number ] | [ 'pass' ];
export type AcknowledgeDecision = [ 'ack' ] | [ 'pass' ];
export type DeclarationDecision = [ 'pick-skat' ] | [ 'declare', Game ];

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
  /** Own discarded skat, only for the declarer after pickup. */
  skat?: Card[]
};

export type ObserveTrickContext = ChooseCardContext;

export type ObserveBidContext = {
  /** Observing player's seat. */
  player: Player
};

export type BidObservation = {
  /** Acting player's seat. */
  player: Player,
  action: 'bid' | 'ack' | 'pass',
  /** Offered/acknowledged bid, or the current bid when passing. */
  bid: number | null
};

export type ObserveDeclarationContext = ObserveBidContext;

/** Accepted declaration, including engine-managed modifiers such as Hand. */
export type DeclarationObservation = Game & {
  player: Player
};

/**
 * Treat inputs as read-only. Decisions must be legal and leave persistent state unchanged.
 * Observation hooks update strategy-owned memory from accepted events.
 */
export interface Strategy {

  /**
   * Return a legal bid (jumps allowed) or pass.
   */
  chooseBid(context: ChooseBidContext, hand: Card[]): BidDecision;

  acknowledgeBid(context: AcknowledgeBidContext, hand: Card[]): AcknowledgeDecision;

  /**
   * Pickup and exchange may be repeated before declaration.
   * Do not declare Hand; the engine tracks it.
   */
  chooseDeclaration(context: ChooseDeclarationContext, hand: Card[]): DeclarationDecision;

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

  /** Observe a completed trick, including the final trick. */
  observeTrick(context: ObserveTrickContext, trick: Trick): void;

  /** Clear per-game state before reusing the strategy for another game. */
  reset(): void;
}
