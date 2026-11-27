export * from './Constants.js';

export {
  beatsCompare,
  cardComponents,
  dealCards,
  findCard,
  getCardValue,
  getJacksModifier,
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
 * @typedef { import('./automa/types').Memory } ImportedMemory
 * @typedef { import('./automa/types').EvaluatedHand } ImportedEvaluatedHand
 * @typedef { import('./automa/types').EvaluationContext } ImportedEvaluationContext
 * @typedef { import('./automa/types').EvaluateHandContext } ImportedEvaluateHandContext
 * @typedef { import('./automa/types').DropSkatContext } ImportedDropSkatContext
 * @typedef { import('./automa/types').ChooseCardContext } ImportedChooseCardContext
 * @typedef { import('./automa/types').ObserveTrickContext } ImportedObserveTrickContext
 */

/**
 * @template T
 * @typedef { import('./automa/types').StrategyReturnValue<T> } ImportedStrategyReturnValue
 */

// Indirect aliases keep bio-dts from removing these public type exports.
/**
 * @typedef {ImportedStrategy} Strategy
 * @typedef {ImportedMemory} Memory
 * @typedef {ImportedEvaluatedHand} EvaluatedHand
 * @typedef {ImportedEvaluationContext} EvaluationContext
 * @typedef {ImportedEvaluateHandContext} EvaluateHandContext
 * @typedef {ImportedDropSkatContext} DropSkatContext
 * @typedef {ImportedChooseCardContext} ChooseCardContext
 * @typedef {ImportedObserveTrickContext} ObserveTrickContext
 */

/**
 * @template T
 * @typedef {ImportedStrategyReturnValue<T>} StrategyReturnValue
 */
