# Crazy Words 2 Go

A German word-invention game for 3–8 people. Run one Node.js server and play from separate phones or laptops. No app or player accounts required.

## One-line install or upgrade

Use Node.js 22 or newer, npm with a user-writable global prefix, and GitHub CLI (`gh`). This repository is private. Run `gh auth login` once with an account that can read its releases. The server account needs the same access for updates. Keep GitHub credentials on the server.

On Linux or macOS with `shasum`, paste this line to download the latest release, verify its checksum and install it. This also upgrades v1.0.0, which predates the built-in updater.

```sh
(d=$(mktemp -d) && cd "$d" && gh release download -R github.com/dermuedejones/crazywords2go -p 'crazywords2go-*.tgz' -p SHA256SUMS && shasum -a 256 -c SHA256SUMS && npm install -g --offline --ignore-scripts --engine-strict ./crazywords2go-*.tgz)
```

If only `sha256sum` is available, replace `shasum -a 256` with `sha256sum`. You can also download the archive from [Releases](https://github.com/dermuedejones/crazywords2go/releases/latest) and run `npm install -g --offline --ignore-scripts ./crazywords2go-1.1.1.tgz` using the downloaded filename. The package bundles all runtime dependencies.

## Run the server

```sh
crazywords2go --auto-update
```

To run without any GitHub checks, use `crazywords2go`. The default port is 3000. Set `PORT` to change it, for example `PORT=8080 crazywords2go`. If you already have a server running, finish any games and restart it after the first upgrade.

| Command | Behavior |
| --- | --- |
| `crazywords2go --auto-update` | Checks at startup and hourly when there are no rooms. Installs a newer stable GitHub release, then reloads once all rooms and connections are gone. Failed checks leave the server running. |
| `crazywords2go --update` | Checks once, installs a newer release if available and exits. Restart any running instance yourself. |
| `crazywords2go --debug` | Starts a local-only server with a solo test option. |

The updater uses `gh`, `tar` and the same npm global prefix you used to install the game. It validates the release tag, SHA-256 checksum, package name, version and executable. Enable it only if you trust the repository's release publishers. Source checkouts use Git for updates.

## Play with friends

1. Open the **server's network address** on every device, including the host. For example, use `http://192.168.1.23:3000` on a trusted Wi-Fi network. Allow incoming connections on that port. A localhost link only works on the server computer.
2. Enter a name, choose **Raum erstellen** and share the QR code, invitation link or five-letter code. The first player hosts the game. Keep your browser tab open. Refreshing it restores the session.
3. Pick letters for your secret prompt. Optionally select **Aussprache aufnehmen** to record up to five seconds out of earshot. Preview or delete the clip before submitting. **Noch am Erfinden** and **Noch am Tippen** list the players who still need to submit.
4. After everyone votes, the server shows each word for seven seconds, then reveals guesses every 2.5 seconds and shows the solution for five seconds. The host can pause, resume or step forward. Tap **Aussprache anhören** during the reveal or replay clips on the scoreboard. The host starts the next round from there.
5. The highest score after six rounds wins. Ties are shared. Open **Spielregeln** for the full German instructions.

### Voice clips on phones

- **HTTP on a private Wi-Fi network** — Tap **Aussprache aufnehmen** to request the phone's recorder. Some browsers open only a file picker. In that case, record a voice memo, save it to Files and use **Audiodatei wählen**. The browser must support the file format.
- **HTTPS or localhost** — Supported browsers record directly with microphone permission. If access fails, use the audio file option.

Choose a short recording up to 5 MB. The browser converts the first five seconds locally. You can listen to or delete the clip before **Wort abgeben** sends it. The original file stays on the device. HTTP traffic is unencrypted, so use it only on a trusted network.

For remote play, put a single server process behind a trusted HTTPS reverse proxy with access controls for your group. Allow JSON requests of at least 216 KB. GitHub Pages cannot host the game server.

The server holds rooms and recordings in memory. Only players in that room can retrieve a clip during its word reveal or on that round's scoreboard. Starting another round, resetting the game or expiring the room clears its clips. Rooms expire after two hours without authenticated requests. Open tabs keep polling. Restarting clears all rooms. If someone loses their session, the host can cancel the game and start a fresh room.

## Test a whole game on one computer

Run `crazywords2go --debug` (from source, `npm start -- --debug`). Open [http://127.0.0.1:3000](http://127.0.0.1:3000), choose **Testspiel mit Bots** and select 2–7 bots.

- **Schnelltest starten** simulates all players for six rounds. Two bots take about 40 seconds.
- **Selbst mitspielen** lets you try tiles, voice recording, guessing, reveal controls and scoring against bots. Reveals run faster in test rooms.

Debug mode binds to the loopback interface. Keep it separate from a public reverse proxy. For real-player testing, open a normal room in separate browser profiles.

## Development and releases

Run `npm ci`, `npm test` and `npm start`. GitHub Actions tests pushes to main and pull requests, then smoke-tests an offline install. From a clean main branch, run `npm version patch` and `git push origin main --follow-tags` for the next patch release. A matching v-prefixed tag publishes the tested archive and SHA256SUMS to GitHub Releases.

This unofficial adaptation follows the 2020 Krazy Wordz rules by Dirk Baumann, Thomas Odenhoven and Matthias Schmitt. It uses 72 original family-friendly prompts and an approximate letter distribution with 27 vowels and 53 consonants. Players judge creativity and forbidden words themselves.
