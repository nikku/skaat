export * from './Constants.js';

export {
  beatsCompare,
  cardComponents,
  dealCards,
  findCard,
  getCardValue,
  getMatadorsModifier,
  getTrickWinner,
  isValidTrickCard,
  semanticCompare,
  semanticSort,
  shuffle
} from './Util.js';

export { default as Game } from './Game.js';

export { Automa, DefaultStrategy } from './automa/index.js';

/**
 * @typedef { import('./automa/types').Strategy } ImportedStrategy
 * @typedef { import('./automa/types').EvaluatedHand } ImportedEvaluatedHand
 * @typedef { import('./automa/types').EvaluationContext } ImportedEvaluationContext
 * @typedef { import('./automa/types').EvaluateHandContext } ImportedEvaluateHandContext
 * @typedef { import('./automa/types').ChooseBidContext } ImportedChooseBidContext
 * @typedef { import('./automa/types').AcknowledgeBidContext } ImportedAcknowledgeBidContext
 * @typedef { import('./automa/types').ChooseDeclarationContext } ImportedChooseDeclarationContext
 * @typedef { import('./automa/types').BidDecision } ImportedBidDecision
 * @typedef { import('./automa/types').AcknowledgeDecision } ImportedAcknowledgeDecision
 * @typedef { import('./automa/types').DeclarationDecision } ImportedDeclarationDecision
 * @typedef { import('./automa/types').ChooseLossGameContext } ImportedChooseLossGameContext
 * @typedef { import('./automa/types').LossGameDecision } ImportedLossGameDecision
 * @typedef { import('./automa/types').DropSkatContext } ImportedDropSkatContext
 * @typedef { import('./automa/types').ChooseCardContext } ImportedChooseCardContext
 * @typedef { import('./automa/types').ObserveTrickContext } ImportedObserveTrickContext
 * @typedef { import('./automa/types').ObserveBidContext } ImportedObserveBidContext
 * @typedef { import('./automa/types').BidObservation } ImportedBidObservation
 * @typedef { import('./automa/types').ObserveDeclarationContext } ImportedObserveDeclarationContext
 * @typedef { import('./automa/types').DeclarationObservation } ImportedDeclarationObservation
 * @typedef { import('./automa/types').ChooseSkatContext } ImportedChooseSkatContext
 * @typedef { import('./automa/types').SkatDecision } ImportedSkatDecision
 * @typedef { import('./automa/types').SkatAction } ImportedSkatAction
 * @typedef { import('./automa/types').SkatObservation } ImportedSkatObservation
 * @typedef { import('./types').Observation } ImportedObservation
 * @typedef { import('./types').AddressedObservation } ImportedAddressedObservation
 * @typedef { import('./types').Transition } ImportedTransition
 * @typedef { import('./types').ObservedGame } ImportedObservedGame
 */

// Indirect aliases keep bio-dts from removing these public type exports.
/**
 * @typedef {ImportedStrategy} Strategy
 * @typedef {ImportedEvaluatedHand} EvaluatedHand
 * @typedef {ImportedEvaluationContext} EvaluationContext
 * @typedef {ImportedEvaluateHandContext} EvaluateHandContext
 * @typedef {ImportedChooseBidContext} ChooseBidContext
 * @typedef {ImportedAcknowledgeBidContext} AcknowledgeBidContext
 * @typedef {ImportedChooseDeclarationContext} ChooseDeclarationContext
 * @typedef {ImportedBidDecision} BidDecision
 * @typedef {ImportedAcknowledgeDecision} AcknowledgeDecision
 * @typedef {ImportedDeclarationDecision} DeclarationDecision
 * @typedef {ImportedChooseLossGameContext} ChooseLossGameContext
 * @typedef {ImportedLossGameDecision} LossGameDecision
 * @typedef {ImportedDropSkatContext} DropSkatContext
 * @typedef {ImportedChooseCardContext} ChooseCardContext
 * @typedef {ImportedObserveTrickContext} ObserveTrickContext
 * @typedef {ImportedObserveBidContext} ObserveBidContext
 * @typedef {ImportedBidObservation} BidObservation
 * @typedef {ImportedObserveDeclarationContext} ObserveDeclarationContext
 * @typedef {ImportedDeclarationObservation} DeclarationObservation
 * @typedef {ImportedChooseSkatContext} ChooseSkatContext
 * @typedef {ImportedSkatDecision} SkatDecision
 * @typedef {ImportedSkatAction} SkatAction
 * @typedef {ImportedSkatObservation} SkatObservation
 * @typedef {ImportedObservation} Observation
 * @typedef {ImportedAddressedObservation} AddressedObservation
 * @typedef {ImportedTransition} Transition
 * @typedef {ImportedObservedGame} ObservedGame
 */
