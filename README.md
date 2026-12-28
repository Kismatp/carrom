# Carrom

Carrom in a tea shop at night, where the loser pays for the tea and the उधारो खाता (credit book) remembers. Beat five regulars, from a schoolboy who should be doing homework to a grandmother who has not lost in fifty years, or play a friend, on the same screen or online. Game 7 of my [10 games in 10 days](https://games.kismatpoudel.com.np/) challenge, by [Kismat Poudel](https://kismatpoudel.com.np/).

```bash
npm install
npm run dev      # http://localhost:5177
npm test         # rules, board and opponent tests
npm run balance  # how long a board takes at each level
npm run build    # static site in dist/
```

## How to play

| | Place the striker | Aim | Shoot |
|---|---|---|---|
| **Mouse or touch** | Drag the slider | Hold the board and move sideways; pull back for power | Let go |
| **Keyboard** | A and D | Left and right arrows; up and down for power | Space |

Slow movements aim finely and quick ones turn further. Push back up to cancel a shot.

- Pocket all nine coins of your colour first. Pocket one and you shoot again.
- The red queen can be taken after your first coin. Pocket one of your own straight after, or she goes back. She must go before your last coin.
- Pocket the striker and one of your coins goes back.
- The winner gets one point for each coin the loser has left, and three for the queen.

Esc or P pauses, M turns the sound off. The pause page can turn the jokes off.

## Online play

Choose **Play online**, invite a friend, and send them the link or the five-character code. Each player sees the board from their own side, and the friend's hand moves as they aim. If a connection drops or a page is reloaded, the game carries on where it was.

There is no server to run and no account. Messages travel through three free public MQTT servers at once (EMQX, HiveMQ and Mosquitto); any one of them is enough. They carry only the coins, the shots and the score. To use your own server, change the list in `src/bus.js`.

## Sound

The effects are real recordings. The voices are written jokes, acted by a computer voice: at most one for each kind of moment on a board, and none repeats until the others have been heard. Credits: [voices](src/voices/README.md), [effects](src/sounds/README.md).

## How it's built

- `src/physics.js`: the board, in centimetres, with 480 small steps a second. The same shot always gives the same result.
- `src/rules.js`: turns, the queen, fouls and points.
- `src/ai.js`: the opponents. Each tries many shots on a copy of the board and picks the best; weaker ones have shakier hands.
- `src/sync.js`: what two phones tell each other. Only the shot is sent; each side rolls the same shot on its own table.
- `src/net.js`, `src/bus.js`: online rooms and the message channel, shared with [Fourfold](https://games.kismatpoudel.com.np/).
- `src/people.js`, `src/view.js`, `src/paint.js`: the regulars, the shop and the board, all made in code.
- `src/main.js`: input, screens and the game loop. `src/aim.js`: the guide line. `src/audio.js`: sound.

## Deployment

Every push to `main` runs the tests, builds the game and publishes it to GitHub Pages. The repository needs **Settings → Pages → Source** set to **GitHub Actions** once.
