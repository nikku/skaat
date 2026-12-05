import { expect } from './chai.js';
import {
  Game,
  Clubs,
  Spades,
  Hearts,
  Diamonds,
  Grand,
  Null,
  Hand,
  Schneider,
  Schwarz,
  Ramsch,
  Schieberamsch,
  isValidTrickCard
} from '../src/index.js';


describe('Observations', function() {

  describe('dealing', function() {

    it('should address the dealt hand only to its owner', function() {

      // given
      const game = new Game();

      // when
      const transition = game.next('start');

      // then
      expect(transition.request).to.eql([ 'ask-bid', 2 ]);
      expect(transition.observations).to.eql(game.state.hands.map((cards, player) =>
        [ { type: 'deal', cards }, player ]));

      for (const [ observation, player ] of transition.observations) {
        if (observation.type === 'deal') {
          expect(observation.cards).not.to.equal(game.state.hands[player]);
        }
      }
    });
  });


  describe('bidding', function() {

    let game;

    beforeEach(function() {
      game = new Game();
      game.next('start');
    });


    it('should address a pass to every player', function() {

      // given
      const actor = 2;

      // when
      const { observations } = game.next('pass', actor);

      // then
      expect(observations).to.eql([ 0, 1, 2 ].map(player =>
        [ { type: 'pass', actor, bid: null }, player ]));
    });


    it('should address a bid to every player', function() {

      // given
      const actor = 2;

      // when
      const { observations } = game.next('bid', actor, 24);

      // then
      expect(observations).to.eql([ 0, 1, 2 ].map(player =>
        [ { type: 'bid', actor, bid: 24 }, player ]));
    });


    it('should address an acknowledgement to every player', function() {

      // given
      game.next('bid', 2, 24);

      // when
      const { observations } = game.next('ack', 1);

      // then
      expect(observations).to.eql([ 0, 1, 2 ].map(player =>
        [ { type: 'ack', actor: 1, bid: 24 }, player ]));
    });


    describe('should preserve the auction’s actors and bids', function() {

      let seen;

      beforeEach(function() {
        seen = [ [], [], [] ];
      });

      function submit(action, actor, ...args) {
        const { request, observations } = game.next(action, actor, ...args);
        for (const [ observation, recipient ] of observations) {
          seen[recipient].push(observation);
        }
        return request;
      }


      it('when the listener does not follow a bid', function() {

        // given
        submit('bid', 2, 18);
        submit('pass', 1);
        submit('bid', 0, 24);

        // when
        const request = submit('pass', 2);

        // then
        seen.forEach(observations => expect(observations).to.eql([
          { type: 'bid', actor: 2, bid: 18 },
          { type: 'pass', actor: 1, bid: 18 },
          { type: 'bid', actor: 0, bid: 24 },
          { type: 'pass', actor: 2, bid: 24 }
        ]));
        expect(request).to.eql([ 'ask-pick-skat', 0 ]);
      });


      it('when the bidder cannot raise an acknowledged bid', function() {

        // given
        submit('bid', 2, 18);
        submit('ack', 1);
        submit('pass', 2);
        submit('bid', 0, 24);
        submit('ack', 1);

        // when
        const request = submit('pass', 0);

        // then
        seen.forEach(observations => expect(observations).to.eql([
          { type: 'bid', actor: 2, bid: 18 },
          { type: 'ack', actor: 1, bid: 18 },
          { type: 'pass', actor: 2, bid: 18 },
          { type: 'bid', actor: 0, bid: 24 },
          { type: 'ack', actor: 1, bid: 24 },
          { type: 'pass', actor: 0, bid: 24 }
        ]));
        expect(request).to.eql([ 'ask-pick-skat', 1 ]);
      });


      it('when everyone passes without a bid', function() {

        // given
        submit('pass', 2);
        submit('pass', 0);

        // when
        const request = submit('pass', 1);

        // then
        seen.forEach(observations => expect(observations).to.eql([
          { type: 'pass', actor: 2, bid: null },
          { type: 'pass', actor: 0, bid: null },
          { type: 'pass', actor: 1, bid: null }
        ]));
        expect(request).to.eql([ 'ask-declare', null ]);
      });
    });
  });


  describe('rejected actions', function() {

    it('should preserve state and previous transition snapshots after rejection', function() {

      // given
      const game = new Game();
      const transition = game.next('start');
      const snapshot = JSON.stringify(transition);
      const before = game.state;

      // when
      const bid = () => game.next('bid', 2, 17);

      // then
      expect(bid).to.throw('expected bid >= 18');
      expect(game.state).to.equal(before);
      expect(JSON.stringify(transition)).to.equal(snapshot);
    });
  });


  describe('skat exchanges', function() {

    it('should expose received skat cards only to the actor', function() {

      // given
      const game = wonAuction();
      const incoming = game.state.skat.slice();

      // when
      const pickup = game.next('pick-skat', 0);

      // then
      expect(pickup.observations).to.eql([
        [ { type: 'pick-skat', actor: 0, cards: incoming }, 0 ],
        [ { type: 'pick-skat', actor: 0 }, 1 ],
        [ { type: 'pick-skat', actor: 0 }, 2 ]
      ]);
    });


    it('should expose discarded skat cards only to the actor', function() {

      // given
      const game = wonAuction();
      game.next('pick-skat', 0);
      const discarded = game.state.hands[0].slice(0, 2);

      // when
      const { observations } = game.next('put-skat', 0, discarded);

      // then
      expect(observations).to.eql([
        [ { type: 'put-skat', actor: 0, cards: discarded }, 0 ],
        [ { type: 'put-skat', actor: 0 }, 1 ],
        [ { type: 'put-skat', actor: 0 }, 2 ]
      ]);
    });


    it('should distinguish passing the skat from passing in the auction', function() {

      // given
      const game = wonAuction();

      // when
      const transition = game.next('pass-skat', 0);

      // then
      expect(transition.request).to.eql([ 'ask-declare', 0 ]);
      expect(transition.observations).to.eql([ 0, 1, 2 ].map(player =>
        [ { type: 'pass-skat', actor: 0 }, player ]));
    });
  });


  describe('declarations', function() {

    it('should report normalized legal announcements to every player', function() {

      // given
      const game = wonAuction();
      game.next('pass-skat', 0);

      // when
      const transition = game.next('declare', 0, { suit: Grand, modifiers: Schwarz });

      // then
      expect(transition.observations).to.eql([ 0, 1, 2 ].map(player => [
        {
          type: 'declare',
          actor: 0,
          game: { suit: Grand, modifiers: Hand | Schwarz | Schneider, player: 0 }
        },
        player
      ]));
    });


    it('should preserve prior observations when rejecting an announcement after pickup', function() {

      // given
      const game = wonAuction();
      game.next('pick-skat', 0);
      const transition = game.next('put-skat', 0, game.state.hands[0].slice(0, 2));
      const snapshot = JSON.stringify(transition);

      // when
      const declare = () => game.next('declare', 0, { suit: Clubs, modifiers: Schneider });

      // then
      expect(declare).to.throw('announcing Schneider or Schwarz requires Hand');
      expect(JSON.stringify(transition)).to.equal(snapshot);
      const corrected = game.next('declare', 0, { suit: Clubs });
      expect(corrected.observations).to.eql([ 0, 1, 2 ].map(player =>
        [ { type: 'declare', actor: 0, game: { suit: Clubs, modifiers: 0, player: 0 } }, player ]));
    });


    it('should report the accepted game, including engine-managed Hand', function() {

      // given
      const game = wonAuction();
      game.next('pass-skat', 0);

      // when
      const transition = game.next('declare', 0, { suit: Clubs });

      // then
      expect(transition.observations).to.eql([ 0, 1, 2 ].map(player =>
        [ { type: 'declare', actor: 0, game: { suit: Clubs, modifiers: Hand, player: 0 } }, player ]));
    });
  });


  describe('card play', function() {

    it('should expose each played card before a completed trick', function() {

      // given
      const game = declaredGame();
      const firstCard = validCard(game, 1);

      // when
      const first = game.next('play-card', 1, firstCard);

      game.next('play-card', 2, validCard(game, 2));
      const lastCard = validCard(game, 0);
      const completed = game.next('play-card', 0, lastCard);

      // then
      expect(first.observations).to.eql([ 0, 1, 2 ].map(player =>
        [ { type: 'play-card', actor: 1, card: firstCard }, player ]));

      for (const player of [ 0, 1, 2 ]) {
        expect(forPlayer(completed, player)).to.eql([
          { type: 'play-card', actor: 0, card: lastCard },
          {
            type: 'trick-complete', game: { suit: Grand, modifiers: Hand, player: 0 },
            trick: game.state.lastTrick
          }
        ]);
      }
    });


    it('should include the last card, final trick and result in one transition', function() {

      // given
      const game = declaredGame();

      // when
      let transition = game.next('play-card', 1, validCard(game, 1));

      while (transition.request[0] !== 'end') {
        const [ , player ] = transition.request;
        transition = game.next('play-card', player, validCard(game, player));
      }

      // then
      for (const player of [ 0, 1, 2 ]) {
        const observations = forPlayer(transition, player);
        expect(observations.map(observation => observation.type)).to.eql([ 'play-card', 'trick-complete', 'end' ]);
        expect(observations[2]).to.eql({ type: 'end', result: game.getResult() });
      }
    });


    it('should include the final trick when Null finishes early', function() {

      // given
      const game = wonAuction();
      game.next('pass-skat', 0);
      game.state.hands = [ [ '♣A' ], [ '♣7' ], [ '♣8' ] ];
      game.next('declare', 0, { suit: Null });

      // when
      game.next('play-card', 1, '♣7');
      game.next('play-card', 2, '♣8');
      const transition = game.next('play-card', 0, '♣A');

      // then
      expect(transition.request).to.eql([ 'end', null ]);
      expect(forPlayer(transition, 0).map(observation => observation.type))
        .to.eql([ 'play-card', 'trick-complete', 'end' ]);
    });
  });


  describe('surrender', function() {

    for (const { name, suit } of [
      { name: 'Null', suit: Null },
      { name: 'Grand', suit: Grand },
      { name: 'Clubs', suit: Clubs },
      { name: 'Spades', suit: Spades },
      { name: 'Hearts', suit: Hearts },
      { name: 'Diamonds', suit: Diamonds }
    ]) {

      describe(name, function() {

        it('should report an opponent surrender before the result', function() {

          // given
          const game = wonAuction();
          game.next('pass-skat', 0);
          game.next('declare', 0, { suit });

          // when
          const transition = game.next('give-up', 1);

          // then
          expect(transition.request).to.eql([ 'end', null ]);
          for (const player of [ 0, 1, 2 ]) {
            expect(forPlayer(transition, player)).to.eql([
              { type: 'give-up', actor: 1 },
              { type: 'end', result: game.getResult() }
            ]);
          }
        });


        it('should report a declarer surrender before the result', function() {

          // given
          const game = wonAuction();
          game.next('pass-skat', 0);
          game.next('declare', 0, { suit });
          game.next('play-card', 1, validCard(game, 1));
          game.next('play-card', 2, validCard(game, 2));

          // when
          const transition = game.next('give-up', 0);

          // then
          expect(transition.request).to.eql([ 'end', null ]);
          for (const player of [ 0, 1, 2 ]) {
            expect(forPlayer(transition, player)).to.eql([
              { type: 'give-up', actor: 0 },
              { type: 'end', result: game.getResult() }
            ]);
          }
        });
      });
    }
  });


  describe('snapshot isolation', function() {

    it('should keep buffered observations independent of later actions', function() {

      // given
      const game = wonAuction();
      const transition = game.next('pick-skat', 0);
      const snapshot = JSON.stringify(transition);

      // when
      game.next('put-skat', 0, game.state.hands[0].slice(0, 2));
      game.next('declare', 0, { suit: Grand });
      game.next('play-card', 1, validCard(game, 1));

      // then
      expect(JSON.stringify(transition)).to.equal(snapshot);
    });


    it('should isolate recipients from one another and from engine state', function() {

      // given
      const game = declaredGame();
      game.next('play-card', 1, validCard(game, 1));
      game.next('play-card', 2, validCard(game, 2));
      const transition = game.next('play-card', 0, validCard(game, 0));
      const other = JSON.stringify(forPlayer(transition, 1));
      const state = JSON.stringify(game.state);

      // when
      for (const observation of forPlayer(transition, 0)) {
        if (observation.type === 'trick-complete') {
          observation.game.suit = Null;
          observation.trick.pop();
        }
      }

      // then
      expect(JSON.stringify(forPlayer(transition, 1))).to.equal(other);
      expect(JSON.stringify(game.state)).to.equal(state);
    });


    it('should isolate result snapshots from other recipients and engine state', function() {

      // given
      const game = declaredGame();
      const transition = game.next('give-up', 1);
      const other = JSON.stringify(forPlayer(transition, 1));
      const state = JSON.stringify(game.state);

      // when
      for (const observation of forPlayer(transition, 0)) {
        if (observation.type === 'end') {
          observation.result.points[0].push([ 'changed', 1 ]);
          observation.result.reason[1] = 'changed';
        }
      }

      // then
      expect(JSON.stringify(forPlayer(transition, 1))).to.equal(other);
      expect(JSON.stringify(game.state)).to.equal(state);
    });
  });


  describe('player-visible games', function() {

    let game, players, request;

    function submit(action, actor = null, ...args) {
      const transition = game.next(action, actor, ...args);
      for (const [ observation, player ] of transition.observations) {
        players[player].observe(observation);
      }
      request = transition.request;
      return request;
    }

    beforeEach(function() {
      game = new Game();
      players = [ 0, 1, 2 ].map(player => new PlayerView(player));
      submit('start');
      submit('pass', 2);
      submit('pass', 0);
      submit('pass', 1);
    });

    function pickAndDiscard(player) {
      expect(request).to.eql([ 'ask-pick-skat', player ]);
      expect(submit('pick-skat', player)).to.eql([ 'ask-skat', player ]);
      const cards = players[player].hand.filter(card => !card.endsWith('J')).slice(0, 2);
      submit('put-skat', player, cards);
    }

    function playDeal() {
      expect(request).to.eql([ 'ask-card', 1 ]);
      for (const player of players) {
        expect(player.hand).to.have.length(10);
      }

      while (request[0] !== 'end') {
        const [ , actor ] = request;
        const player = players[actor];
        const card = player.hand.find(card => isValidTrickCard(card, player.trick, player.hand, player.game.suit));
        submit('play-card', actor, card);
      }
    }

    function expectPlayerViews(exchange) {
      for (const player of players) {
        const opening = [ 'deal', 'pass', 'pass', 'pass', 'declare', ...exchange ];
        expect(player.observations.slice(0, opening.length).map(observation => observation.type))
          .to.eql(opening);
        expect(player.hand).to.have.length(0);
        expect(player.observations.filter(observation => observation.type === 'play-card')).to.have.length(30);
        expect(player.observations.filter(observation => observation.type === 'trick-complete')).to.have.length(10);
        expect(player.observations.slice(-3).map(observation => observation.type))
          .to.eql([ 'play-card', 'trick-complete', 'end' ]);
        expect(player.result).to.eql(game.getResult());
        expect(player.result.player).to.equal(null);
      }
    }


    describe('Ramsch', function() {

      it('should allow a complete deal using only addressed observations', function() {

        // given
        const declaration = { suit: Ramsch };

        // when
        submit('declare', null, declaration);
        playDeal();

        // then
        expectPlayerViews([]);
      });
    });


    describe('Schieberamsch', function() {

      beforeEach(function() {
        submit('declare', null, { suit: Schieberamsch });
      });


      describe('when everyone picks up the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          pickAndDiscard(1);
          pickAndDiscard(2);

          // when
          pickAndDiscard(0);
          playDeal();

          // then
          expectPlayerViews([ 'pick-skat', 'put-skat', 'pick-skat', 'put-skat', 'pick-skat', 'put-skat' ]);
        });
      });


      describe('when only forehand passes the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          submit('pass-skat', 1);
          pickAndDiscard(2);

          // when
          pickAndDiscard(0);
          playDeal();

          // then
          expectPlayerViews([ 'pass-skat', 'pick-skat', 'put-skat', 'pick-skat', 'put-skat' ]);
        });
      });


      describe('when only middlehand passes the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          pickAndDiscard(1);
          submit('pass-skat', 2);

          // when
          pickAndDiscard(0);
          playDeal();

          // then
          expectPlayerViews([ 'pick-skat', 'put-skat', 'pass-skat', 'pick-skat', 'put-skat' ]);
        });
      });


      describe('when forehand and middlehand pass the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          submit('pass-skat', 1);
          submit('pass-skat', 2);

          // when
          pickAndDiscard(0);
          playDeal();

          // then
          expectPlayerViews([ 'pass-skat', 'pass-skat', 'pick-skat', 'put-skat' ]);
        });
      });


      describe('when only rearhand passes the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          pickAndDiscard(1);
          pickAndDiscard(2);

          // when
          submit('pass-skat', 0);
          playDeal();

          // then
          expectPlayerViews([ 'pick-skat', 'put-skat', 'pick-skat', 'put-skat', 'pass-skat' ]);
        });
      });


      describe('when forehand and rearhand pass the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          submit('pass-skat', 1);
          pickAndDiscard(2);

          // when
          submit('pass-skat', 0);
          playDeal();

          // then
          expectPlayerViews([ 'pass-skat', 'pick-skat', 'put-skat', 'pass-skat' ]);
        });
      });


      describe('when middlehand and rearhand pass the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          pickAndDiscard(1);
          submit('pass-skat', 2);

          // when
          submit('pass-skat', 0);
          playDeal();

          // then
          expectPlayerViews([ 'pick-skat', 'put-skat', 'pass-skat', 'pass-skat' ]);
        });
      });


      describe('when everyone passes the skat', function() {

        it('should allow play using only addressed observations', function() {

          // given
          submit('pass-skat', 1);
          submit('pass-skat', 2);

          // when
          submit('pass-skat', 0);
          playDeal();

          // then
          expectPlayerViews([ 'pass-skat', 'pass-skat', 'pass-skat' ]);
        });
      });
    });
  });
});


function wonAuction() {
  const game = new Game();
  game.next('start');
  game.next('pass', 2);
  game.next('bid', 0, 24);
  game.next('pass', 1);
  return game;
}


function declaredGame() {
  const game = wonAuction();
  game.next('pass-skat', 0);
  game.next('declare', 0, { suit: Grand });
  return game;
}


/**
 * @param {import('../src/types').Transition} transition
 * @param {number} player
 */
function forPlayer(transition, player) {
  return transition.observations.filter(([ , recipient ]) => recipient === player).map(([ observation ]) => observation);
}


function validCard(game, player) {
  const hand = game.state.hands[player];
  return hand.find(card => isValidTrickCard(card, game.state.currentTrick, hand, game.state.game.suit));
}


// A player view built only from addressed observations, not authoritative state.
class PlayerView {
  constructor(player) {
    this.player = player;
    this.hand = [];
    this.trick = [];
    this.game = null;
    this.result = null;
    this.observations = [];
  }

  /** @param {import('../src/types').Observation} observation */
  observe(observation) {
    this.observations.push(observation);

    switch (observation.type) {
    case 'deal':
      this.hand = observation.cards;
      break;
    case 'declare':
      this.game = observation.game;
      break;
    case 'pick-skat':
      if (observation.actor === this.player) {
        this.hand = this.hand.concat(observation.cards);
      }
      break;
    case 'put-skat':
      if (observation.actor === this.player) {
        this.hand = this.hand.filter(card => !observation.cards.includes(card));
      }
      break;
    case 'play-card':
      this.trick.push([ observation.actor, observation.card ]);
      if (observation.actor === this.player) {
        this.hand = this.hand.filter(card => card !== observation.card);
      }
      break;
    case 'trick-complete':
      this.trick = [];
      break;
    case 'end':
      this.result = observation.result;
      break;
    }
  }
}
