export type Seven = "7";
export type Eight = "8";
export type Nine = "9";
export type Ten = "10";
export type Jack = "J";
export type Queen = "Q";
export type King = "K";
export type Ace = "A";
export type Grand = "G";
export type Null = "N";
export type Ramsch = "R";
export type Schieberamsch = "SR";
export type Clubs = "♣";
export type Spades = "♠";
export type Hearts = "♥";
export type Diamonds = "♦";
export type Schneider = 1;
export type Schwarz = 2;
export type Contra = 4;
export type Re = 12;
export type Bock = 28;
export type Overt = 32;
export type Hand = 64;
export type NoModifiers = 0;
export type AllModifiers = 127;
export type Win = "win";
export type Loss = "loss";

export type ColorSuit =
    Clubs |
    Spades |
    Hearts |
    Diamonds;

export type OtherSuit =
    Null |
    Grand |
    Ramsch |
    Schieberamsch;

export type Suit = ColorSuit | OtherSuit;

export type Picture =
    Seven |
    Eight |
    Nine |
    Ten |
    Jack |
    Queen |
    King |
    Ace;

export type Card = `${ColorSuit}${Picture}`;

/** Seat index within a deal, not a persistent player identifier. */
export type Player = number;

export type GameModifiers = number;
export type GameStep = string;

export type DeclaredGame = {
  suit: Suit;
  modifiers: GameModifiers;
  matadors: number;
};

export type PointsPart = [ string, number ];

export type Result = {
  outcome: Win | Loss,

  /**
   * Declarer, or null for Ramsch and Schieberamsch.
   */
  player: Player | null,
  points: PointsPart[][],
  /** Suit/Grand chosen to settle an already lost, overbid Null declaration. */
  settlementSuit?: ColorSuit | Grand,
  reason?: [ Player, string ]
};

export type BiddingState = {
  leader: Player;
  bidder: Player;
  acknowledger: Player;
  participants: Player[];
  bid: number
};

export type PlayedCard = [ Player, Card ];

export type Trick = PlayedCard[];

export type ObservedGame = {
  suit: Suit;
  modifiers: GameModifiers;
  player: Player | null;
};

export type Observation =
  | { type: 'deal'; cards: Card[] }
  | { type: 'bid' | 'ack' | 'pass'; actor: Player; bid: number | null }
  | { type: 'pick-skat' | 'pass-skat' | 'put-skat'; actor: Player; cards?: Card[] }
  | { type: 'declare'; actor: Player | null; game: ObservedGame }
  | { type: 'play-card'; actor: Player; card: Card }
  | { type: 'trick-complete'; game: ObservedGame; trick: Trick }
  | { type: 'give-up'; actor: Player }
  | { type: 'end'; result: Result };

export type AddressedObservation = [ observation: Observation, player: Player ];

export type Transition = {
  request: [ step: GameStep, actor: Player | null ];
  observations: AddressedObservation[];
};

/** Authoritative controller state, including private cards and history. */
export type State = {

  /**
   * Player hands
   */
  hands: Card[][];

  /**
   * Skat
   */
  skat: Card[];

  initialHands: Card[][];
  initialSkat: Card[];

  skatExchange?: {
    passed: Player[];
    completed: Player[];
  };

  /**
   * (Partial) bidding
   */
  bidding?: Partial<BiddingState>;

  /**
   * Announced game
   */
  game?: Partial<DeclaredGame>;

  /** Declarer's explicit Suit/Grand choice under ISkO 3.6.2. */
  nullSettlement?: ColorSuit | Grand;

  currentTrick: Trick;
  lastTrick: Trick;

  /**
   * Declarer after bidding, or null if everyone passed.
   */
  player?: Player | null;

  tricksByPlayer: Trick[][];

  tricks: Trick[];

  result?: Partial<Result>;
};
