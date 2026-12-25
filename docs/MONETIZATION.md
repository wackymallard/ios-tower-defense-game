# Making money from Hivehold

Nothing is for sale today. The shop, ad offers and purchase handling are already built, but they stay
hidden until the game is given a working store. To see them, run `npm run dev` and add `?store=test`
to the address. That practice store charges nothing.

## What is ready

| Item | Id | Type | Suggested US price |
| --- | --- | --- | --- |
| Starter hive (300 jelly and the Rose hive) | `starter` | Non-consumable | $2.99 |
| Skip every ad | `skip_ads` | Non-consumable | $4.99 |
| Jar of jelly (150) | `jelly_small` | Consumable | $1.99 |
| Barrel of jelly (900) | `jelly_large` | Consumable | $7.99 |
| Rose hive, Slate hive | `skin_rose`, `skin_slate` | Non-consumable | $1.99 |

Two optional ads are also ready: a second chance after losing, and doubling a run's jelly. Both are the
player's choice. Nothing interrupts play. The prices are starting guesses, not research, so test them.

The game already makes sure that a purchase is paid out only once, that restored purchases don't hand
out jelly twice, and that erasing progress keeps what was paid for.

## Turning it on

1. Join the Apple Developer Program and accept the Paid Apps agreement in App Store Connect.
2. Create the products above in App Store Connect with the same ids.
3. Add a purchase plugin such as `@capgo/native-purchases`, and for ads `@capacitor-community/admob`.
   Both have releases for Capacitor 9, which this project uses.
4. In `src/platform/store.ts`, write a provider with the five functions in `StoreProvider` and return it
   from `createStore()` when `Capacitor.isNativePlatform()` is true:

   | Function | Job |
   | --- | --- |
   | `products()` | List what is on sale, with the price text Apple returns |
   | `buy(id)` | Run Apple's purchase sheet. Return the transaction id as `receipt`, or `null` if cancelled |
   | `restore()` | Return everything this Apple ID already owns |
   | `adReady(place)` | Is an ad loaded? |
   | `showAd(place)` | Show it. Return `true` only if the reward was earned |

5. Finish a consumable's transaction only after `grant()` has run and the save is written. Otherwise a crash
   at the wrong moment could lose something a player paid for.
6. Test with a Sandbox Apple ID, then through TestFlight.

## Things Apple will check

- Digital items must be sold through Apple's in-app purchase.
- The shop needs a Restore purchases button. It has one.
- Ads need an ad network id in `Info.plist`, or the app will crash when it opens. They also change your privacy
  answers in App Store Connect and `PrivacyInfo.xcprivacy`, and may need the tracking permission prompt.
- The cartoon look may appeal to children. The Kids category has strict limits on ads and purchases, so decide
  early whether you want to be in it.

## When to turn it on

Release it free first and watch whether people come back the next day. Ads and purchases earn little if
players leave after one run, and it is far easier to fix the fun before money depends on it.
