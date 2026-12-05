/**
 * @typedef {import('./types').Observation} Observation
 * @typedef {import('./types').State} State
 * @typedef {import('./types').Player} Player
 */

/**
 * Project an accepted transition into independent player-visible snapshots.
 *
 * @param {Player[]} players
 * @param {string} action
 * @param {Player | null} actor
 * @param {unknown[]} args
 * @param {Partial<State>} before
 * @param {Partial<State>} after
 * @return {import('./types').AddressedObservation[]}
 */
export default function createObservations(players, action, actor, args, before, after) {
  return players.flatMap(player => {

    /** @type {Observation[]} */
    const observations = [];

    switch (action) {
    case 'start':
      observations.push({ type: 'deal', cards: after.hands[player].slice() });
      break;

    case 'bid':
    case 'ack':
    case 'pass':
      observations.push({ type: action, actor, bid: after.bidding.bid || null });
      break;

    case 'pick-skat':
    case 'pass-skat':
    case 'put-skat':
      observations.push({
        type: action,
        actor,
        ...(player === actor && action !== 'pass-skat' ? { cards: after.skat.slice() } : {})
      });
      break;

    case 'declare':
      observations.push({ type: action, actor, game: observedGame(after) });
      break;

    case 'play-card':
      observations.push({ type: action, actor, card: /** @type {import('./types').Card} */ (args[0]) });

      if (after.tricks.length > before.tricks.length) {
        observations.push({
          type: 'trick-complete',
          game: observedGame(after),
          trick: after.lastTrick.map(([ player, card ]) => [ player, card ])
        });
      }
      break;

    case 'give-up':
      if (!before.game.suit && after.game.suit) {
        observations.push({ type: 'declare', actor, game: observedGame(after) });
      }
      observations.push({ type: action, actor });
      break;
    }

    if (after.result && after.result !== before.result) {
      const { points, reason } = after.result;
      observations.push({
        type: 'end',
        result: {
          .../** @type {import('./types').Result} */ (after.result),
          points: points.map(parts => parts.map(([ label, value ]) => [ label, value ])),
          ...(reason ? { reason: [ reason[0], reason[1] ] } : {})
        }
      });
    }

    return observations.map(observation =>
      /** @type {import('./types').AddressedObservation} */ ([ observation, player ]));
  });
}

/**
 * @param {Partial<State>} state
 * @return {import('./types').ObservedGame}
 */
function observedGame(state) {
  const { suit, modifiers } = state.game;
  return { suit, modifiers, player: state.player };
}
