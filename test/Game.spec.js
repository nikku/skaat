import { expect } from './chai.js';

import {
  Game,
  Grand,
  Clubs,
  Spades,
  Hearts,
  Diamonds,
  Ramsch,
  Schieberamsch,
  Hand,
  Null,
  Overt,
  Schwarz,
  Schneider,
  NoModifiers,
  isValidTrickCard,
  getTrickWinner,
  AllCards,
  BidValues
} from '../src/index.js';


describe('Game', function() {

  describe('initialization', function() {

    for (const player of [ 0, 1, 2 ]) {

      it(`should continue from the pending request for player <${player}>`, function() {

        // given
        const original = new Game();
        let { request } = original.next('start');
        if (player !== 2) {
          ({ request } = original.next('pass', 2));
        }
        if (player === 1) {
          ({ request } = original.next('pass', 0));
        }

        const state = original.state;
        const game = new Game({}, { state, request });

        // when
        const wrongActor = () => game.next('bid', (player + 1) % 3, 18);

        // then
        expect(game.state).to.equal(state);
        expect(wrongActor).to.throw('unexpected actor');
        expect(game.state).to.equal(state);
        expect(game.next('bid', player, 18).request)
          .to.eql(original.next('bid', player, 18).request);
        expect(game.state.bidding).to.eql(original.state.bidding);
      });
    }


    it('should continue an all-pass position with the controller as actor', function() {

      // given
      const original = new Game();
      original.next('start');
      original.next('pass', 2);
      original.next('pass', 0);
      const { request } = original.next('pass', 1);
      const game = new Game({}, { state: original.state, request });

      // then
      expect(() => game.next('declare', 0, { suit: Ramsch })).to.throw('unexpected actor');
      expect(game.next('declare', null, { suit: Ramsch }).request).to.eql([ 'ask-card', 1 ]);
      expect(game.state.player).to.equal(null);
      expect(game.state.game.suit).to.equal(Ramsch);
    });


    it('should retain the request values supplied at initialization', function() {

      // given
      const original = new Game();
      const { request } = original.next('start');
      const game = new Game({}, { state: original.state, request });

      // when
      request[0] = 'end';
      request[1] = 0;

      // then
      expect(game.next('bid', 2, 18).request).to.eql([ 'ask-ack', 1 ]);
    });


    it('should reject an unknown pending step', function() {

      // when
      const create = () => new Game({}, { state: {}, request: [ 'unknown', 0 ] });

      // then
      expect(create).to.throw('state <unknown> required');
    });
  });


  describe('dealing', function() {

    it('should deal hands and skat while retaining the initial cards', function() {

      // given
      const game = new Game();

      // when
      game.next('start');

      // then
      for (const hand of game.state.hands) {
        expect(hand).to.have.length(10);
      }

      expect(game.state.skat).to.have.length(2);

      expect(game.state.skat).to.eql(game.state.initialSkat);
      expect(game.state.hands).to.eql(game.state.initialHands);
    });
  });


  describe('bidding', function() {

    for (const bid of [ Infinity, -Infinity, NaN ]) {

      it(`should reject nonfinite bid <${bid}> without changing state`, function() {

        // given
        const game = new Game();
        game.next('start');
        const before = game.state;
        const snapshot = JSON.stringify(before);

        // when
        const submit = () => game.next('bid', 2, bid);

        // then
        expect(submit).to.throw('expected integral bid');
        expect(game.state).to.equal(before);
        expect(JSON.stringify(game.state)).to.equal(snapshot);
        expect(game.next('bid', 2, 18).request).to.eql([ 'ask-ack', 1 ]);
      });
    }


    for (const bid of [ 19, 21, 25, 51, 56, 128, 217, 265, 1000 ]) {

      it(`should reject non-game bid <${bid}> without changing state`, function() {

        // given
        const game = new Game();
        game.next('start');
        const before = game.state;
        const snapshot = JSON.stringify(before);

        // when
        const submit = () => game.next('bid', 2, bid);

        // then
        expect(submit).to.throw('invalid game value');
        expect(game.state).to.equal(before);
        expect(JSON.stringify(game.state)).to.equal(snapshot);
        expect(game.next('bid', 2, 18).request).to.eql([ 'ask-ack', 1 ]);
      });
    }


    for (const bid of BidValues) {

      it(`should accept game value <${bid}> as an opening bid`, function() {

        // given
        const game = new Game();
        game.next('start');

        // then
        expect(game.next('bid', 2, bid).request).to.eql([ 'ask-ack', 1 ]);
      });
    }


    it('should require a higher bid after acknowledgement', function() {

      // given
      const game = new Game();
      game.next('start');
      game.next('bid', 2, 18);
      game.next('ack', 1);
      const before = game.state;

      // when
      const repeat = () => game.next('bid', 2, 18);

      // then
      expect(repeat).to.throw('expected bid >= 19');
      expect(game.state).to.equal(before);
      expect(game.next('bid', 2, 20).request).to.eql([ 'ask-ack', 1 ]);
    });


    it('should require a higher bid from a new challenger', function() {

      // given
      const game = new Game();
      game.next('start');
      game.next('bid', 2, 18);
      game.next('pass', 1);
      const before = game.state;

      // then
      expect(() => game.next('bid', 0, 18)).to.throw('expected bid >= 19');
      expect(game.state).to.equal(before);
      expect(game.next('bid', 0, 20).request).to.eql([ 'ask-ack', 2 ]);
    });


    it('should allow acknowledgement but no further bid at the maximum', function() {

      // given
      const game = new Game();
      game.next('start');
      game.next('bid', 2, 264);
      game.next('ack', 1);
      const before = game.state;

      // then
      expect(() => game.next('bid', 2, 264)).to.throw('expected bid >= 265');
      expect(() => game.next('bid', 2, 265)).to.throw('invalid game value');
      expect(game.state).to.equal(before);
      expect(game.next('pass', 2).request).to.eql([ 'ask-bid', 0 ]);
      expect(game.next('pass', 0).request).to.eql([ 'ask-pick-skat', 1 ]);
    });


    it('should request acknowledgement from player zero', function() {

      // given
      const game = new Game();
      game.next('start');
      game.state.bidding.acknowledger = 0;

      // when
      const { request } = game.next('bid', 2, 18);

      // then
      expect(request).to.eql([ 'ask-ack', 0 ]);
      expect(game.next('ack', 0).request).to.eql([ 'ask-bid', 2 ]);
    });


    it('should finish the auction when player zero is the remaining leader', function() {

      // given
      const game = new Game();
      game.next('start');
      game.state.bidding = {
        bidder: 2,
        acknowledger: 0,
        participants: [ 0, 2 ],
        leader: 0,
        bid: 18
      };

      // when
      const { request } = game.next('pass', 2);

      // then
      expect(request).to.eql([ 'ask-pick-skat', 0 ]);
      expect(game.state.player).to.equal(0);
      expect(game.state.bidding).to.eql({ leader: 0, bid: 18 });
    });


    it('should retain the winning bid and declarer', function() {

      // given
      const game = new Game();

      // when
      expect(game.next('start').request).to.eql([ 'ask-bid', 2 ]);

      expect(game.state.bidding).to.deep.include({
        acknowledger: 1,
        bidder: 2,
        participants: [ 0, 1, 2 ]
      });

      expect(game.next('bid', 2, 18).request).to.eql([ 'ask-ack', 1 ]);

      expect(game.state.bidding.bid).to.eql(18);

      expect(game.next('pass', 1).request).to.eql([ 'ask-bid', 0 ]);

      expect(game.next('bid', 0, 20).request).to.eql([ 'ask-ack', 2 ]);

      expect(game.state.bidding.bid).to.eql(20);

      expect(game.next('pass', 2).request).to.eql([ 'ask-pick-skat', 0 ]);

      // then
      expect(game.state.bidding).to.eql({
        leader: 0,
        bid: 20
      });

      expect(game.state.player).to.eql(0);
    });


    it('should leave the all-pass decision to the controller', function() {

      // given
      const game = new Game();
      game.next('start');
      game.next('pass', 2);
      game.next('pass', 0);

      // when
      const { request } = game.next('pass', 1);

      // then
      expect(request).to.eql([ 'ask-declare', null ]);
      expect(game.getResult()).not.to.exist;
      expect(game.state.player).to.equal(null);
    });
  });


  describe('skat pickup and discard', function() {

    it('should pick skat', function() {

      // given
      const game = new Game();

      expect(game.next('start').request).to.eql([ 'ask-bid', 2 ]);
      expect(game.next('pass', 2).request).to.eql([ 'ask-bid', 0 ]);
      expect(game.next('pass', 0).request).to.eql([ 'ask-bid', 1 ]);
      expect(game.next('bid', 1, 18).request).to.eql([ 'ask-pick-skat', 1 ]);

      // when
      const hand = game.state.hands[1];
      const skat = game.state.skat;

      expect(game.next('pick-skat', 1).request).to.eql([ 'ask-skat', 1 ]);

      const newSkat = [ hand[1], hand[5] ];
      const newHand = hand.concat(skat).filter(c => !newSkat.includes(c));

      expect(game.next('put-skat', 1, newSkat).request).to.eql([ 'ask-declare', 1 ]);

      // then
      expect(game.state.hands[1]).to.eql(newHand);
      expect(game.state.skat).to.eql(newSkat);
      expect(game.state.game.modifiers & Hand).to.eql(0);
    });


    it('should preserve cards and previous state across pickup and discard', function() {

      // given
      const game = new Game();
      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);
      const dealt = game.state;
      const cards = [ ...dealt.hands.flat(), ...dealt.skat ].sort();

      // when
      game.next('pick-skat', 0);
      const picked = game.state;
      const discard = picked.hands[0].slice(0, 2);
      const { request } = game.next('put-skat', 0, discard);

      // then
      expect(request).to.eql([ 'ask-declare', 0 ]);
      expect(dealt.hands.map(hand => hand.length)).to.eql([ 10, 10, 10 ]);
      expect(picked.hands[0]).to.have.length(12);
      expect(game.state.hands.map(hand => hand.length)).to.eql([ 10, 10, 10 ]);
      expect(game.state.skat).to.eql(discard);
      expect([ ...game.state.hands.flat(), ...game.state.skat ].sort()).to.eql(cards);
      expect(game.state.game.modifiers & Hand).to.equal(0);
    });


    it('should retain Hand when passing the skat', function() {

      // given
      const game = new Game();
      game.next('start');
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);

      // when
      const { request } = game.next('pass-skat', 0);
      game.next('declare', 0, { suit: Clubs });

      // then
      expect(request).to.eql([ 'ask-declare', 0 ]);
      expect(game.state.game.modifiers & Hand).to.equal(Hand);
    });


    it('should allow declarer jacks to be discarded', function() {

      // given
      const game = new Game();
      game.next('start');
      game.state.hands = [ AllCards.slice(0, 10), AllCards.slice(10, 20), AllCards.slice(20, 30) ];
      game.state.skat = AllCards.slice(30);
      game.next('pass', 2);
      game.next('bid', 0, 24);
      game.next('pass', 1);
      game.next('pick-skat', 0);

      // when
      const { request } = game.next('put-skat', 0, [ '♣J', '♣A' ]);

      // then
      expect(request).to.eql([ 'ask-declare', 0 ]);
      expect(game.state.skat).to.eql([ '♣J', '♣A' ]);
      expect(game.state.game.modifiers & Hand).to.equal(0);
    });


    describe('discard validation', function() {

      let game;
      let snapshot;

      beforeEach(function() {
        game = wonAuction();
        game.next('pick-skat', 0);
        snapshot = JSON.stringify(game.state);
      });


      for (const count of [ 0, 1, 3 ]) {

        it(`should reject ${count} discarded cards without changing state`, function() {

          // given
          const before = game.state;
          const cards = before.hands[0].slice(0, count);

          // when
          const discard = () => game.next('put-skat', 0, cards);

          // then
          expect(discard).to.throw('must put two cards');
          expect(game.state).to.equal(before);
          expect(JSON.stringify(game.state)).to.equal(snapshot);
        });
      }


      it('should reject duplicate discards without changing state', function() {

        // given
        const before = game.state;
        const card = before.hands[0][0];

        // when
        const discard = () => game.next('put-skat', 0, [ card, card ]);

        // then
        expect(discard).to.throw('must put two distinct cards');
        expect(game.state).to.equal(before);
        expect(JSON.stringify(game.state)).to.equal(snapshot);
      });


      it('should reject discarding another player’s card without changing state', function() {

        // given
        const before = game.state;
        const cards = [ before.hands[0][0], before.hands[1][0] ];

        // when
        const discard = () => game.next('put-skat', 0, cards);

        // then
        expect(discard).to.throw('cannot drop what is not on your hand');
        expect(game.state).to.equal(before);
        expect(JSON.stringify(game.state)).to.equal(snapshot);
      });


      it('should retain an engine-owned copy of accepted discards', function() {

        // given
        const cards = game.state.hands[0].slice(0, 2);
        const expected = cards.slice();
        game.next('put-skat', 0, cards);

        // when
        cards.pop();

        // then
        expect(game.state.skat).to.eql(expected);
      });
    });


    describe('pickup requests', function() {

      it('should require a pickup decision before declaration', function() {

        // given
        const game = wonAuction();
        const before = game.state;

        // when
        const declare = () => game.next('declare', 0, { suit: Clubs });

        // then
        expect(declare).to.throw('no transition');
        expect(game.state).to.equal(before);
      });


      it('should reject a pickup decision from another player', function() {

        // given
        const game = wonAuction();
        const before = game.state;

        // when
        const pass = () => game.next('pass-skat', 1);

        // then
        expect(pass).to.throw('unexpected actor');
        expect(game.state).to.equal(before);
      });


      describe('after passing the skat', function() {

        it('should not offer pickup again', function() {

          // given
          const game = wonAuction();
          game.next('pass-skat', 0);
          const before = game.state;

          // when
          const pick = () => game.next('pick-skat', 0);
          const pass = () => game.next('pass-skat', 0);

          // then
          expect(pick).to.throw('no transition');
          expect(pass).to.throw('no transition');
          expect(game.state).to.equal(before);
        });
      });


      describe('after exchanging the skat', function() {

        it('should not offer pickup again', function() {

          // given
          const game = wonAuction();
          game.next('pick-skat', 0);
          game.next('put-skat', 0, game.state.hands[0].slice(0, 2));
          const before = game.state;

          // when
          const pick = () => game.next('pick-skat', 0);
          const pass = () => game.next('pass-skat', 0);

          // then
          expect(pick).to.throw('no transition');
          expect(pass).to.throw('no transition');
          expect(game.state).to.equal(before);
        });
      });
    });


    describe('Schieberamsch', function() {

      describe('exchange validation', function() {

        let game;

        beforeEach(function() {
          game = allPassedGame();
          game.state.hands = [ AllCards.slice(10, 20), AllCards.slice(0, 10), AllCards.slice(20, 30) ];
          game.state.skat = AllCards.slice(30);
          game.next('declare', null, { suit: Schieberamsch });
        });


        it('should reject jack discards without changing state', function() {

          // given
          game.next('pick-skat', 1);
          const before = game.state;
          const snapshot = JSON.stringify(before);

          // when
          const discard = () => game.next('put-skat', 1, [ '♣J', '♣A' ]);

          // then
          expect(discard).to.throw('cannot discard jacks');
          expect(game.state).to.equal(before);
          expect(JSON.stringify(game.state)).to.equal(snapshot);
        });


        it('should require a discard after pickup', function() {

          // given
          game.next('pick-skat', 1);
          const before = game.state;

          // when
          const pass = () => game.next('pass-skat', 1);

          // then
          expect(pass).to.throw('no transition');
          expect(game.state).to.equal(before);
        });


        it('should reject pickup decisions out of order', function() {

          // given
          const before = game.state;

          // when
          const pass = () => game.next('pass-skat', 2);

          // then
          expect(pass).to.throw('unexpected actor');
          expect(game.state).to.equal(before);
        });


        it('should not accept another declaration during the exchange', function() {

          // given
          const before = game.state;

          // when
          const declare = () => game.next('declare', 1, { suit: Ramsch });

          // then
          expect(declare).to.throw('no transition');
          expect(game.state).to.equal(before);
        });
      });


      describe('exchange order', function() {

        let game, request, originalCards;

        beforeEach(function() {
          game = allPassedGame();
          originalCards = [ ...game.state.hands.flat(), ...game.state.skat ].sort();
          request = game.next('declare', null, { suit: Schieberamsch }).request;
          expect(game.state.game).to.eql({ suit: Schieberamsch, modifiers: 0 });
        });

        function pickAndDiscard(player) {
          expect(request).to.eql([ 'ask-pick-skat', player ]);
          const incoming = game.state.skat.slice();
          expect(game.next('pick-skat', player).request).to.eql([ 'ask-skat', player ]);
          expect(game.state.hands[player]).to.have.length(12);
          expect(incoming.every(card => game.state.hands[player].includes(card))).to.be.true;
          const hand = game.state.hands[player];
          request = game.next('put-skat', player, hand.filter(card => !card.endsWith('J')).slice(0, 2)).request;
          expectConservedCards();
        }

        function pass(player) {
          expect(request).to.eql([ 'ask-pick-skat', player ]);
          request = game.next('pass-skat', player).request;
          expectConservedCards();
        }

        function expectConservedCards() {
          expect(game.state.hands.map(hand => hand.length)).to.eql([ 10, 10, 10 ]);
          expect([ ...game.state.hands.flat(), ...game.state.skat ].sort()).to.eql(originalCards);
        }

        function expectCompletedExchange(passed) {
          expect(request).to.eql([ 'ask-card', 1 ]);
          expect(game.state.skatExchange).to.eql({ passed, completed: [ 1, 2, 0 ] });
        }


        it('should visit every player when everyone picks up the skat', function() {

          // given
          pickAndDiscard(1);
          pickAndDiscard(2);

          // when
          pickAndDiscard(0);

          // then
          expectCompletedExchange([]);
        });


        it('should continue after only forehand passes', function() {

          // given
          pass(1);
          pickAndDiscard(2);

          // when
          pickAndDiscard(0);

          // then
          expectCompletedExchange([ 1 ]);
        });


        it('should continue after only middlehand passes', function() {

          // given
          pickAndDiscard(1);
          pass(2);

          // when
          pickAndDiscard(0);

          // then
          expectCompletedExchange([ 2 ]);
        });


        it('should continue after forehand and middlehand pass', function() {

          // given
          pass(1);
          pass(2);

          // when
          pickAndDiscard(0);

          // then
          expectCompletedExchange([ 1, 2 ]);
        });


        it('should start play after only rearhand passes', function() {

          // given
          pickAndDiscard(1);
          pickAndDiscard(2);

          // when
          pass(0);

          // then
          expectCompletedExchange([ 0 ]);
        });


        it('should start play after forehand and rearhand pass', function() {

          // given
          pass(1);
          pickAndDiscard(2);

          // when
          pass(0);

          // then
          expectCompletedExchange([ 1, 0 ]);
        });


        it('should start play after middlehand and rearhand pass', function() {

          // given
          pickAndDiscard(1);
          pass(2);

          // when
          pass(0);

          // then
          expectCompletedExchange([ 2, 0 ]);
        });


        it('should start play after everyone passes', function() {

          // given
          pass(1);
          pass(2);

          // when
          pass(0);

          // then
          expectCompletedExchange([ 1, 2, 0 ]);
        });
      });
    });


  });


  describe('declaration', function() {

    describe('overbid Null', function() {

      const hand = [ '♣J', '♣7', '♣8', '♣9', '♠7', '♠8', '♠9', '♥7', '♥8', '♥9' ];
      const skat = [ '♦7', '♦8' ];

      for (const { name, modifiers, value, overbid, loss } of [
        { name: 'Null', modifiers: NoModifiers, value: 23, overbid: 24, loss: 48 },
        { name: 'Null Hand', modifiers: Hand, value: 35, overbid: 36, loss: 72 },
        { name: 'Null Overt', modifiers: Overt, value: 46, overbid: 48, loss: 96 },
        { name: 'Null Hand Overt', modifiers: Hand | Overt, value: 59, overbid: 60, loss: 120 }
      ]) {

        it(`should start ${name} at its fixed value`, function() {

          // given
          const game = nullDeclarationGame(hand, skat, value, modifiers & Hand);

          // when
          const { request } = game.next('declare', 1, { suit: Null, modifiers: modifiers & Overt });

          // then
          expect(request).to.eql([ 'ask-card', 1 ]);
          expect(game.getResult()).not.to.exist;
        });


        it(`should finish overbid ${name} without requesting card play`, function() {

          // given
          const game = nullDeclarationGame(hand, skat, overbid, modifiers & Hand);

          // when
          const { request, observations } = game.next('declare', 1, {
            suit: Null, modifiers: modifiers & Overt
          });

          // then
          expect(request).to.eql([ 'end', null ]);
          expect(game.state.tricks).not.to.exist;
          expect(game.state.tricksByPlayer).not.to.exist;
          expect(game.state.currentTrick).not.to.exist;
          expect(game.getResult()).to.eql({
            outcome: 'loss',
            reason: [ 1, 'overbid' ],
            player: 1,
            points: [ [], [ [ 'points', -loss ] ], [] ]
          });
          const endObservations = observations.filter(([ observation ]) => observation.type === 'end');
          expect(endObservations).to.have.length(3);
          for (const [ observation ] of endObservations) {
            expect(observation).to.eql({ type: 'end', result: game.getResult() });
          }
          expect(() => game.next('declare', 1, { suit: Clubs })).to.throw('no transitions from <end>');
          expect(() => game.next('play-card', 1, hand[0])).to.throw('no transitions from <end>');
        });
      }


      for (const { hiddenSkat, loss } of [
        { hiddenSkat: [ '♦7', '♦8' ], loss: 90 },
        { hiddenSkat: [ '♣J', '♦7' ], loss: 72 }
      ]) {

        it(`should use the actual hidden skat when settling Null Hand at 36 for ${loss}`, function() {

          // given
          const cards = [
            '♣A', '♣10', '♣K', '♠A', '♠10', '♠K', '♥A', '♥10', '♦A', '♦10'
          ];
          const game = nullDeclarationGame(cards, hiddenSkat, 36, Hand);

          // when
          const { request } = game.next('declare', 1, { suit: Null });

          // then
          expect(request).to.eql([ 'end', null ]);
          expect(game.getResult().points).to.eql([ [], [ [ 'points', -loss ] ], [] ]);
          expect(game.state.hands[1]).to.eql(cards);
          expect(game.state.skat).to.eql(hiddenSkat);
        });
      }
    });


    describe('announced win levels', function() {

      for (const suit of [ Clubs, Spades, Hearts, Diamonds, Grand ]) {
        for (const modifiers of [ Schneider, Schwarz, Schneider | Schwarz ]) {

          it(`should reject ${suit} with modifiers ${modifiers} after pickup without changing state`, function() {

            // given
            const game = new Game();
            game.next('start');
            game.next('bid', 2, 18);
            game.next('pass', 1);
            game.next('pass', 0);
            game.next('pick-skat', 2);
            game.next('put-skat', 2, game.state.hands[2].slice(0, 2));
            const before = game.state;
            const snapshot = JSON.stringify(before);
            const declaration = { suit, modifiers };

            // when
            const declare = () => game.next('declare', 2, declaration);

            // then
            expect(declare).to.throw('announcing Schneider or Schwarz requires Hand');
            expect(game.state).to.equal(before);
            expect(JSON.stringify(game.state)).to.equal(snapshot);
            expect(declaration).to.eql({ suit, modifiers });
            expect(game.next('declare', 2, { suit }).request).to.eql([ 'ask-card', 1 ]);
            expect(game.state.game.modifiers).to.equal(0);
          });


          it(`should accept ${suit} with modifiers ${modifiers} after passing the skat`, function() {

            // given
            const game = wonAuction();
            game.next('pass-skat', 0);
            const declaration = { suit, modifiers };

            // when
            const { request } = game.next('declare', 0, declaration);

            // then
            expect(request).to.eql([ 'ask-card', 1 ]);
            expect(game.state.game).to.include({
              suit,
              modifiers: Hand | modifiers | (modifiers & Schwarz ? Schneider : 0)
            });
            expect(declaration).to.eql({ suit, modifiers });
          });
        }
      }


      for (const modifiers of [ Schneider, Schwarz ]) {

        it(`should reject Null with modifiers ${modifiers} even after passing the skat`, function() {

          // given
          const game = wonAuction();
          game.next('pass-skat', 0);
          const before = game.state;
          const snapshot = JSON.stringify(before);

          // when
          const declare = () => game.next('declare', 0, { suit: Null, modifiers });

          // then
          expect(declare).to.throw(`illegal modifier <${modifiers === Schneider ? 'Schneider' : 'Schwarz'}> for suit <Null>`);
          expect(game.state).to.equal(before);
          expect(JSON.stringify(game.state)).to.equal(snapshot);
        });
      }


      it('should retain Overt when inferring Schneider from legal announced Schwarz', function() {

        // given
        const game = wonAuction();
        game.next('pass-skat', 0);

        // when
        game.next('declare', 0, { suit: Grand, modifiers: Overt | Schwarz });

        // then
        expect(game.state.game).to.include({
          suit: Grand,
          modifiers: Hand | Overt | Schwarz | Schneider
        });
      });
    });


    describe('after exchanging the skat', function() {

      let game;

      beforeEach(function() {
        game = wonAuction();
        game.next('pick-skat', 0);
        game.next('put-skat', 0, game.state.hands[0].slice(0, 2));
      });


      it('should reject an unknown suit', function() {

        // given
        const declaration = { suit: 'F' };

        // when
        const declare = () => game.next('declare', 0, declaration);

        // then
        expect(declare).to.throw('unknown suit <F>');
      });


      it('should reject explicitly declaring Hand', function() {

        // given
        const declaration = { suit: Null, modifiers: Hand };

        // when
        const declare = () => game.next('declare', 0, declaration);

        // then
        expect(declare).to.throw('cannot declare Hand');
      });


      describe('after a rejected declaration', function() {

        it('should accept a corrected declaration', function() {

          // given
          expect(() => game.next('declare', 0, { suit: 'F' })).to.throw('unknown suit');

          // when
          const { request } = game.next('declare', 0, { suit: Grand });

          // then
          expect(request).to.eql([ 'ask-card', 1 ]);
          expect(game.state.game.suit).to.equal(Grand);
          expect(game.state.player).to.equal(0);
        });
      });


      describe('Null', function() {

        it('should still allow Null Overt after pickup', function() {

          // when
          const { request } = game.next('declare', 0, { suit: Null, modifiers: Overt });

          // then
          expect(request).to.eql([ 'ask-card', 1 ]);
          expect(game.state.game).to.include({ suit: Null, modifiers: Overt });
        });


        it('should reject Schneider', function() {

          // given
          const declaration = { suit: Null, modifiers: Schneider };

          // when
          const declare = () => game.next('declare', 0, declaration);

          // then
          expect(declare).to.throw('illegal modifier <Schneider> for suit <Null>');
        });


        it('should reject Schwarz', function() {

          // given
          const declaration = { suit: Null, modifiers: Schwarz };

          // when
          const declare = () => game.next('declare', 0, declaration);

          // then
          expect(declare).to.throw('illegal modifier <Schwarz> for suit <Null>');
        });
      });


      describe('suit games', function() {

        for (const suit of [ Clubs, Spades, Hearts, Diamonds ]) {

          it(`should include the skat when counting ${suit} matadors beyond the jacks`, function() {

            // given
            const game = wonAuction();
            const nonTrumps = AllCards.filter(card => !card.startsWith(suit) && !card.endsWith('J'));
            game.state.hands[0] = [
              '♣J', '♠J', '♥J', '♦J', `${suit}A`,
              ...nonTrumps.slice(0, 5)
            ];
            game.state.skat = [ `${suit}10`, nonTrumps[5] ];
            game.next('pass-skat', 0);

            // when
            game.next('declare', 0, { suit });

            // then
            expect(game.state.game.matadors).to.eql(6);
          });
        }

      });

    });


    it('should require a declarer for a suit game', function() {

      // given
      const game = allPassedGame();
      const before = game.state;

      // when
      const declare = () => game.next('declare', null, { suit: Clubs });

      // then
      expect(declare).to.throw('requires a player');
      expect(game.state).to.equal(before);
    });


    describe('Ramsch', function() {

      it('should reject declaration modifiers', function() {

        // given
        const game = allPassedGame();
        const before = game.state;

        // when
        const declare = () => game.next('declare', null, { suit: Ramsch, modifiers: Hand });

        // then
        expect(declare).to.throw('illegal modifiers');
        expect(game.state).to.equal(before);
      });


      it('should not replace a won auction', function() {

        // given
        const game = wonAuction();
        game.next('pass-skat', 0);
        const before = game.state;

        // when
        const declare = () => game.next('declare', 0, { suit: Ramsch });

        // then
        expect(declare).to.throw('all-pass auction');
        expect(game.state).to.equal(before);
      });
    });


    describe('Schieberamsch', function() {

      it('should reject declaration modifiers', function() {

        // given
        const game = allPassedGame();
        const before = game.state;

        // when
        const declare = () => game.next('declare', null, { suit: Schieberamsch, modifiers: Hand });

        // then
        expect(declare).to.throw('illegal modifiers');
        expect(game.state).to.equal(before);
      });


      it('should not replace a won auction', function() {

        // given
        const game = wonAuction();
        game.next('pass-skat', 0);
        const before = game.state;

        // when
        const declare = () => game.next('declare', 0, { suit: Schieberamsch });

        // then
        expect(declare).to.throw('all-pass auction');
        expect(game.state).to.equal(before);
      });
    });
  });


  describe('card play', function() {

    describe('after a declaration', function() {

      it('should initialize an empty trick history', function() {

        // given
        const game = wonAuction();
        game.next('pass-skat', 0);

        // when
        const { request } = game.next('declare', 0, { suit: Grand });

        // then
        expect(request).to.eql([ 'ask-card', 1 ]);
        expect(game.state.game).to.include({ suit: Grand, modifiers: Hand });
        expect(game.state.player).to.equal(0);
        expect(game.state.lastTrick).to.equal(null);
        expect(game.state.tricksByPlayer).to.eql([ [], [], [] ]);
        expect(game.state.tricks).to.eql([]);
        expect(game.state.currentTrick).to.eql([]);
      });
    });


    describe('within a trick', function() {

      let game;

      beforeEach(function() {
        game = wonAuction();
        game.next('pass-skat', 0);
        game.next('declare', 0, { suit: Grand });
      });


      it('should replace only the acting player’s hand', function() {

        for (const player of [ 1, 2, 0 ]) {

          // given
          const before = game.state.hands;
          const snapshot = before.map(hand => hand.slice());
          const card = validCard(game, player);

          // when
          game.next('play-card', player, card);

          // then
          expect(game.state.hands[player]).to.eql(before[player].filter(c => c !== card));
          expect(game.state.hands[player]).not.to.equal(before[player]);
          for (const other of [ 0, 1, 2 ].filter(p => p !== player)) {
            expect(game.state.hands[other]).to.equal(before[other]);
          }
          expect(before).to.eql(snapshot);
        }
      });


      it('should request cards in player order until the trick is complete', function() {

        // given
        const firstCard = validCard(game, 1);

        // when
        const first = game.next('play-card', 1, firstCard);
        const second = game.next('play-card', 2, validCard(game, 2));

        // then
        expect(first.request).to.eql([ 'ask-card', 2 ]);
        expect(second.request).to.eql([ 'ask-card', 0 ]);
      });


      it('should record a completed trick', function() {

        // given
        const first = validCard(game, 1);
        game.next('play-card', 1, first);
        const second = validCard(game, 2);
        game.next('play-card', 2, second);
        const third = validCard(game, 0);
        const trick = [ [ 1, first ], [ 2, second ], [ 0, third ] ];

        // when
        game.next('play-card', 0, third);

        // then
        expect(game.state.lastTrick).to.eql(trick);
        expect(game.state.tricks).to.eql([ trick ]);
        expect(game.state.currentTrick).to.eql([]);
        const winner = getTrickWinner(game.state.lastTrick, Grand);
        expect(game.state.tricksByPlayer).to.eql(
          [ 0, 1, 2 ].map(player => player === winner ? [ trick ] : [])
        );
      });


      it('should request the next card from the trick winner', function() {

        // given
        game.next('play-card', 1, validCard(game, 1));
        game.next('play-card', 2, validCard(game, 2));

        // when
        const { request } = game.next('play-card', 0, validCard(game, 0));

        // then
        const winner = getTrickWinner(game.state.lastTrick, Grand);
        expect(request).to.eql([ 'ask-card', winner ]);
      });
    });


    describe('complete deals', function() {

      describe('Null', function() {

        it('should score a finished deal', function() {

          // given
          const game = new Game();

          expect(game.next('start').request).to.eql([ 'ask-bid', 2 ]);
          expect(game.next('pass', 2).request).to.eql([ 'ask-bid', 0 ]);
          expect(game.next('bid', 0, 23).request).to.eql([ 'ask-ack', 1 ]);
          expect(game.next('pass', 1).request).to.eql([ 'ask-pick-skat', 0 ]);
          expect(game.next('pass-skat', 0).request).to.eql([ 'ask-declare', 0 ]);

          // when
          let next = game.next('declare', 0, {
            suit: Null
          }).request;

          expect(game.state.game).to.include({
            modifiers: NoModifiers | Hand,
            suit: Null
          });

          expect(game.state.game.matadors).not.to.exist;

          while (next) {

            const [ action, player ] = next;

            if (action === 'ask-card') {
              expect(player).to.exist;

              const card = validCard(game, player);

              next = game.next('play-card', player, card).request;

              continue;
            }

            if (action === 'end') {
              break;
            }

            expect(action).not.to.exist;
          }

          // then
          expect(game.state.result).to.have.keys([
            'outcome',
            'player',
            'points'
          ]);

          expect(game.state.result.player).to.eql(0);

          const expectedPoints = game.state.result.outcome === 'loss' ? -70 : 35;

          expect(game.state.result.points).to.eql([
            [
              [ 'points', expectedPoints ]
            ],
            [],
            []
          ]);
        });
      });


      describe('Clubs', function() {

        it('should score a finished deal', function() {

          // given
          const game = new Game();

          expect(game.next('start').request).to.eql([ 'ask-bid', 2 ]);
          expect(game.next('pass', 2).request).to.eql([ 'ask-bid', 0 ]);
          expect(game.next('bid', 0, 24).request).to.eql([ 'ask-ack', 1 ]);
          expect(game.next('pass', 1).request).to.eql([ 'ask-pick-skat', 0 ]);
          expect(game.next('pass-skat', 0).request).to.eql([ 'ask-declare', 0 ]);

          // when
          let next = game.next('declare', 0, {
            suit: Clubs
          }).request;

          expect(game.state.game).to.include({
            modifiers: NoModifiers | Hand,
            suit: Clubs
          });

          expect(game.state.game.matadors).to.exist;

          while (next) {

            const [ action, player ] = next;

            if (action === 'ask-card') {
              expect(player).to.exist;

              const card = validCard(game, player);

              next = game.next('play-card', player, card).request;

              continue;
            }

            if (action === 'end') {
              break;
            }

            expect(action).not.to.exist;
          }

          // then
          expect(game.state.tricks).to.have.length(10);

          expect(game.state.result).to.have.keys([
            'outcome',
            'player',
            'points'
          ]);

          expect(game.state.result.player).to.eql(0);

          expect(game.state.result.points[0]).to.have.length(1);
        });
      });


      describe('Grand', function() {

        it('should score a finished deal', function() {

          // given
          const game = new Game();

          expect(game.next('start').request).to.eql([ 'ask-bid', 2 ]);
          expect(game.next('pass', 2).request).to.eql([ 'ask-bid', 0 ]);
          expect(game.next('pass', 0).request).to.eql([ 'ask-bid', 1 ]);
          expect(game.next('bid', 1, 24).request).to.eql([ 'ask-pick-skat', 1 ]);
          expect(game.next('pass-skat', 1).request).to.eql([ 'ask-declare', 1 ]);

          // when
          let next = game.next('declare', 1, {
            suit: Grand,
            modifiers: Schneider | Overt
          }).request;

          expect(game.state.game).to.include({
            modifiers: NoModifiers | Hand | Schneider | Overt,
            suit: Grand
          });

          while (next) {

            const [ action, player ] = next;

            if (action === 'ask-card') {
              expect(player).to.exist;

              const card = validCard(game, player);

              next = game.next('play-card', player, card).request;

              continue;
            }

            if (action === 'end') {
              break;
            }

            expect(action).not.to.exist;
          }

          // then
          expect(game.state.tricks).to.have.length(10);

          expect(game.state.result).to.have.keys([
            'outcome',
            'player',
            'points'
          ]);

          expect(game.state.result.player).to.eql(1);

          expect(game.state.result.points[1]).to.have.length(1);
        });
      });


      describe('Ramsch', function() {

        it('should play all ten tricks', function() {

          // given
          const game = new Game();

          expect(game.next('start').request).to.eql([ 'ask-bid', 2 ]);
          expect(game.next('pass', 2).request).to.eql([ 'ask-bid', 0 ]);
          expect(game.next('pass', 0).request).to.eql([ 'ask-bid', 1 ]);

          // when
          expect(game.next('pass', 1).request).to.eql([ 'ask-declare', null ]);

          let next = game.next('declare', null, { suit: Ramsch }).request;

          expect(game.state.game).to.include({
            suit: Ramsch,
            modifiers: 0
          });

          while (next) {

            const [ action, player ] = next;

            if (action === 'ask-card') {
              expect(player).to.exist;

              const card = validCard(game, player);

              next = game.next('play-card', player, card).request;

              continue;
            }

            if (action === 'end') {
              break;
            }

            expect(action).not.to.exist;
          }

          // then
          expect(game.state.tricks).to.have.length(10);
          expect(game.state.result).to.exist;
          expect(game.state.player).to.equal(null);
          expect(game.getResult().player).to.equal(null);
        });

        describe('when forehand can take every trick', function() {

          it('should award a Durchmarsch without designating a declarer', function() {

            // given
            const game = durchmarschGame();

            // when
            let next = game.next('declare', null, { suit: Ramsch }).request;

            while (next[0] !== 'end') {
              const player = next[1];
              next = game.next('play-card', player, validCard(game, player)).request;
            }

            // then
            expect(game.state.tricksByPlayer.map(tricks => tricks.length)).to.eql([ 0, 10, 0 ]);
            expect(game.getResult()).to.eql({
              outcome: 'win',
              player: null,
              points: [ [], [ [ 'points', 120 ] ], [] ]
            });
            expect(game.state.tricks.flat().map(play => play[1]).concat(game.state.skat).sort())
              .to.eql(AllCards.slice().sort());
          });
        });
      });


      describe('Schieberamsch', function() {

        describe('when everyone passes the skat and forehand takes every trick', function() {

          it('should multiply the Durchmarsch award without designating a declarer', function() {

            // given
            const game = durchmarschGame();
            game.next('declare', null, { suit: Schieberamsch });
            game.next('pass-skat', 1);
            game.next('pass-skat', 2);

            // when
            let next = game.next('pass-skat', 0).request;
            while (next[0] !== 'end') {
              const player = next[1];
              next = game.next('play-card', player, validCard(game, player)).request;
            }

            // then
            expect(game.state.tricksByPlayer.map(tricks => tricks.length)).to.eql([ 0, 10, 0 ]);
            expect(game.getResult()).to.eql({
              outcome: 'win',
              player: null,
              points: [ [], [ [ 'points', 960 ] ], [] ]
            });
            expect(game.state.tricks.flat().map(play => play[1]).concat(game.state.skat).sort())
              .to.eql(AllCards.slice().sort());
          });
        });
      });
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

        let game;

        beforeEach(function() {
          game = wonAuction();
          game.next('pass-skat', 0);
          game.next('declare', 0, { suit });
        });


        it('should finish with a loss when the declarer surrenders', function() {

          // given
          game.next('play-card', 1, validCard(game, 1));
          game.next('play-card', 2, validCard(game, 2));

          // when
          const { request } = game.next('give-up', 0);

          // then
          expect(request).to.eql([ 'end', null ]);
          expect(game.getResult()).to.include({ player: 0, outcome: 'loss' });
          expect(game.getResult().reason).to.eql([ 0, 'give-up' ]);
        });


        it('should finish with a win when an opponent surrenders', function() {

          // given
          const opponent = 1;

          // when
          const { request } = game.next('give-up', opponent);

          // then
          expect(request).to.eql([ 'end', null ]);
          expect(game.getResult()).to.include({ player: 0, outcome: 'win' });
          expect(game.getResult().reason).to.eql([ opponent, 'give-up' ]);
        });
      });
    }


    describe('unfinished Grand', function() {

      it('should settle all remaining tricks when an opponent surrenders before play', function() {

        // given
        const game = wonAuction();
        game.next('pass-skat', 0);
        game.next('declare', 0, { suit: Grand });
        const { matadors } = game.state.game;

        // when
        const { request } = game.next('give-up', 1);

        // then
        expect(request).to.eql([ 'end', null ]);
        expect(game.getResult()).to.eql({
          player: 0,
          outcome: 'win',
          reason: [ 1, 'give-up' ],
          points: [ [ [ 'points', 24 * (matadors + 4) ] ], [], [] ]
        });
      });


      it('should settle the unfinished trick without rewriting played history', function() {

        // given
        const game = wonAuction();
        game.next('pass-skat', 0);
        game.next('declare', 0, { suit: Grand });
        game.next('play-card', 1, validCard(game, 1));
        const { matadors } = game.state.game;
        const hands = game.state.hands.map(hand => hand.slice());
        const trick = game.state.currentTrick.slice();

        // when
        game.next('give-up', 2);

        // then
        expect(game.getResult().points).to.eql([ [ [ 'points', 24 * (matadors + 4) ] ], [], [] ]);
        expect(game.state.hands).to.eql(hands);
        expect(game.state.currentTrick).to.eql(trick);
        expect(game.state.tricks).to.eql([]);
      });
    });


    describe('Ramsch', function() {

      it('should reject surrender without changing state', function() {

        // given
        const game = allPassedGame();
        game.next('declare', null, { suit: Ramsch });
        const before = game.state;

        // when
        const surrender = () => game.next('give-up', 1);

        // then
        expect(surrender).to.throw('cannot give up');
        expect(game.state).to.equal(before);
      });
    });


    describe('Schieberamsch', function() {

      it('should reject surrender after the exchange without changing state', function() {

        // given
        const game = allPassedGame();
        game.next('declare', null, { suit: Schieberamsch });
        game.next('pass-skat', 1);
        game.next('pass-skat', 2);
        game.next('pass-skat', 0);
        const before = game.state;

        // when
        const surrender = () => game.next('give-up', 1);

        // then
        expect(surrender).to.throw('cannot give up');
        expect(game.state).to.equal(before);
      });
    });
  });


  describe('error handling', function() {

    it('should handle invalid action', function() {

      // given
      const game = new Game();

      // when
      const invalidAction = () => game.next('foo');

      // then
      expect(invalidAction).to.throw(/no transition initial -> foo/);

    });


    it('should handle invalid actor', function() {

      // given
      const game = new Game();

      // when
      game.next('start');

      // then
      expect(function() {
        game.next('bid', 0);
      }).to.throw(/unexpected actor <0>/);

    });

  });

});


// helpers ////////////////

function nullDeclarationGame(hand, skat, bid, modifiers = NoModifiers) {
  const remaining = AllCards.filter(card => !hand.includes(card) && !skat.includes(card));

  return new Game({}, {
    state: {
      hands: [ remaining.slice(0, 10), hand.slice(), remaining.slice(10) ],
      skat: skat.slice(),
      player: 1,
      game: { modifiers },
      bidding: { bid, leader: 1 }
    },
    request: [ 'ask-declare', 1 ]
  });
}


function wonAuction() {
  const game = new Game();
  game.next('start');
  game.next('pass', 2);
  game.next('bid', 0, 24);
  game.next('pass', 1);
  return game;
}


function allPassedGame() {
  const game = new Game();
  game.next('start');
  for (const player of [ 2, 0, 1 ]) {
    game.next('pass', player);
  }
  return game;
}


function durchmarschGame() {
  const game = allPassedGame();
  const hand = /** @type {import('../src/types').Card[]} */ ([
    '♣J', '♠J', '♥J', '♦J', '♣A', '♣10', '♣K', '♣Q', '♣9', '♣8'
  ]);
  const skat = /** @type {import('../src/types').Card[]} */ ([ '♦7', '♦8' ]);
  const remaining = AllCards.filter(card => !hand.includes(card) && !skat.includes(card));
  game.state.hands = [ remaining.slice(0, 10), hand, remaining.slice(10) ];
  game.state.skat = skat;
  return game;
}


function validCard(game, player) {

  const {
    hands,
    currentTrick: trick
  } = game.state;

  const {
    suit
  } = game.state.game;

  const hand = hands[player];

  return hand.find(card => isValidTrickCard(card, trick, hand, suit));
}
