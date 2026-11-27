/**
 * @typedef { import('./types').Memory } Memory
 */

/**
 * @template T
 *
 * @typedef { import('./types').StrategyReturnValue<T> } StrategyReturnValue
 */

/**
 * @template T
 *
 * @param {StrategyReturnValue<T>} value
 * @param {Memory} memory
 *
 * @return { { value: T, memory: Memory } }
 */
export function withMemory(value, memory) {

  if (typeof value === 'object' && 'memory' in value) {
    return value;
  }

  return {
    value,
    memory
  };
}
