# Changelog

All notable changes to [skaat](https://github.com/nikku/skaat) are documented here. We use [semantic versioning](http://semver.org/) for releases.

## Unreleased

___Note:__ Yet to be released changes appear here._

* `FEAT`: allow full initialization from any point ([#13](https://github.com/nikku/skaat/pull/13))
* `FEAT`: count all matadors, not only Jacks ([#4](https://github.com/nikku/skaat/pull/4))
* `FEAT`: support pluggable bot strategies
* `FEAT`: add `Automa.reset()` to reuse bots across games
* `FEAT`: support Ramsch and Schieberamsch, including Jungfrau and Durchmarsch
* `FEAT`: separate skat pickup from declaration
* `FEAT`: return addressed, player-visible observation snapshots from the core
* `FIX`: require Hand for announcing win levels (Schneider, Schwarz) ([#5](https://github.com/nikku/skaat/pull/5))
* `FIX`: reject nonfinite bids ([#10](https://github.com/nikku/skaat/pull/10))
* `FIX`: apply Contra, Re and Bock multipliers without counting partial modifier masks
* `FIX`: preserve Null surrender outcomes
* `FIX`: count overbids as lost Suit/Grand games ([#6](https://github.com/nikku/skaat/pull/6))
* `FIX`: automatically settle overbid Null at the cheapest Suit/Grand loss ([#14](https://github.com/nikku/skaat/pull/14))
* `FIX`: require increasing, valid Skat bids ([#11](https://github.com/nikku/skaat/pull/11))
* `FIX`: include skat points in suit and Grand results
* `FIX`: score Schneider at the 90-point and 30-point boundaries
* `FIX`: determine Schwarz from tricks rather than card points
* `FIX`: settle remaining cards and tricks after an opponent surrenders
* `FIX`: correct Ramsch skat assignment, tied losses, Jungfrau and Durchmarsch
* `FIX`: reject invalid or duplicate skat discards without changing state
* `FIX`: prevent bots from discarding the same card twice when putting the skat
* `FIX`: update only the card owner's hand after play ([#8](https://github.com/nikku/skaat/pull/8))
* `FIX`: include the expected actor in invalid-turn errors
* `FIX`: preserve player zero in actor checks ([#9](https://github.com/nikku/skaat/pull/9))
* `FIX`: include nested type declarations in the distribution

### Breaking Changes

* Initialize a game from existing point with `{ state, request }` ([#13](https://github.com/nikku/skaat/pull/13)).
* `Result.player` identifies the declarer and is `null` for Ramsch variants.
* Won auctions request `ask-pick-skat` before `ask-declare`; pickup cannot be repeated.
* Declare Ramsch variants with actor `null` after all-pass, not after a won auction.
* Strategies implement `chooseSkat`; `chooseDeclaration` only declares. Pickup, discard, and declaration receive prospective `game`.
* `Game.next()` returns `{ request, observations }`; observations are `[ observation, player ]` pairs.
* Replace `Automa.observeBid`, `observeDeclaration`, and `observeTrick` with `observe(observation)`.
* Initialize `Automa` with a `player` seat, during construction or reset
* `Automa` takes `{ player?, strategy? }` as arguments
* Remove `skat` from decision contexts; discarded cards are delivered through observations.
* Remove `pickedSkat` from declaration context; use `game.modifiers & Hand`.
* Rename `Game.state.playerTricks` to `Game.state.tricksByPlayer`.
* Rename the `GameState` type to `DeclaredGame`.
* Rename `Game.state.jacks` to `Game.state.matadors` ([#4](https://github.com/nikku/skaat/pull/4))

## 0.3.1

* `FIX`: mark as side-effect free

## 0.3.0

* `FEAT`: improve `Game` typings

## 0.2.0

* `FEAT`: improve typings
* `FIX`: rename `Suite` to `Suit`

## 0.1.1

* `FIX`: expose `Game.state` via types

## 0.1.0

* `CHORE`: turn into module
* `DEPS`: update dependencies

## ...

Check `git log` for earlier history.
