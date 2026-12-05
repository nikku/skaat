import {
  Hand,
  Schneider,
  BidValues
} from '../src/index.js';

import { expect } from './chai.js';


describe('Constants', function() {

  it('should contain exactly the distinct ascending Suit, Grand and Null bid values', function() {

    // given
    // Up to 11 suit matadors + game + six Hand/announcement/achievement levels.
    const suitValues = [ 9, 10, 11, 12 ].flatMap(base =>
      Array.from({ length: 17 }, (_, i) => base * (i + 2))
    );

    // Grand has at most four matadors instead of eleven.
    const grandValues = Array.from({ length: 10 }, (_, i) => 24 * (i + 2));
    const nullValues = [ 23, 35, 46, 59 ];
    const expected = [ ...new Set([ ...suitValues, ...grandValues, ...nullValues ]) ]
      .sort((a, b) => a - b);

    // then
    expect(BidValues).to.eql(expected);
  });


  it('should combine', function() {

    const foop = Hand | Schneider;

    expect(foop & Schneider).to.eql(Schneider);
    expect(foop & Hand).to.eql(Hand);
  });

});

