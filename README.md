# Crazy Words 2 Go

German browser party game for 3–8 people. One machine runs the server. Everyone plays in a browser. This unofficial adaptation follows the uploaded 2020 Krazy Wordz rules by Dirk Baumann, Thomas Odenhoven and Matthias Schmitt. It uses 72 original family-friendly prompts and an approximate letter distribution with 27 vowels and 53 consonants. Players judge creativity and forbidden words themselves.

## Install from GitHub Releases

Install Node.js 22 or newer and sign into GitHub CLI with access to this private repository. For version 1.0.0 run

```sh
gh release download v1.0.0 --repo dermuedejones/crazywords2go --pattern '*.tgz'
npm install -g ./crazywords2go-1.0.0.tgz
crazywords2go
```

Alternatively download the .tgz from [Releases](https://github.com/dermuedejones/crazywords2go/releases) and run the last two commands from the download directory. The archive bundles its runtime dependencies. Set PORT to change the default port of 3000.

## Play

On the same Wi-Fi, open the server computer's LAN address, for example `http://192.168.1.23:3000`. Use that address on the host device too so the invite link and QR code work for everyone. Localhost works only on the server computer. Allow incoming connections on the selected port from your trusted network.

Choose **Raum erstellen** and share the QR code, URL or five-letter code. The first player controls the game and reveals. Use **Spielregeln** for the German instructions. Keep each tab open. Refreshing the same tab reconnects. If someone loses their session during play, the host can cancel the game and the group can create a fresh room.

Rooms are held in memory and disappear after two hours without requests or when the process stops. Use one server process. For remote play put it behind an HTTPS reverse proxy with access controls for your group. This app is designed for trusted groups and has no account system. GitHub Pages cannot run the server.

## Development and releases

Run `npm ci`, `npm test` and `npm start`. GitHub Actions tests pushes to main and pull requests, then smoke-tests an offline install. To release a new version, update the version in package.json and package-lock.json with `npm version patch` from a clean main branch, then run `git push origin main --follow-tags`. A matching v-prefixed tag publishes the tested npm archive and SHA256SUMS to GitHub Releases.
