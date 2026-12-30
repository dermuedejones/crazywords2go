# Crazy Words 2 Go

Ein Wortspiel für 3–8 Personen. Ein Rechner startet den Server, alle anderen spielen im Browser auf ihrem eigenen Gerät.

## Schnellstart mit einem Befehl

Öffne ein Terminal in einem **leeren, beschreibbaren Ordner**. Der passende Einzeiler lädt die aktuelle ZIP herunter, entpackt sie und startet den Server. Du brauchst Node.js ab Version 22 oder [fnm](https://github.com/Schniz/fnm) zum Einrichten von Node.js 24.

**Windows PowerShell**

```powershell
& { $ErrorActionPreference = 'Stop'; Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/dermuedejones/crazywords2go/releases/latest/download/CrazyWords2Go.zip' -OutFile CrazyWords2Go.zip; Expand-Archive -LiteralPath CrazyWords2Go.zip -DestinationPath .; & .\CrazyWords2Go\Start.ps1 }
```

**Linux Bash** (mit `curl` und `unzip`)

```bash
curl -fL https://github.com/dermuedejones/crazywords2go/releases/latest/download/CrazyWords2Go.zip -o CrazyWords2Go.zip && unzip -q CrazyWords2Go.zip && bash ./CrazyWords2Go/start.sh
```

Öffne danach [http://localhost:3000](http://localhost:3000). Für spätere Starts reicht im selben Ordner `.\CrazyWords2Go\Start.ps1` oder `bash ./CrazyWords2Go/start.sh`. Das Spiel prüft beim Start selbst auf Updates.

## ZIP manuell entpacken und starten

[**CrazyWords2Go.zip herunterladen**](https://github.com/dermuedejones/crazywords2go/releases/latest/download/CrazyWords2Go.zip)

Entpacke die ZIP vollständig in einen neuen, beschreibbaren Ordner. Öffne den Ordner mit `Start.ps1`, `start.sh` und `server.js`. Die ZIP enthält alle Spielabhängigkeiten. Du brauchst weder npm noch einen GitHub-Login. Das separate GitHub-Archiv „Source code (zip)“ enthält nur den Quellcode.

Wer bisher den Ordner `package` aus einer alten Version verwendet hat, beendet den alten Server mit **Strg+C** und entpackt einmal die neue ZIP. Lass den alten Ordner unangetastet. Laufende Partien sind nur im Arbeitsspeicher gespeichert.

### Windows (PowerShell)

Doppelklick auf **Start.cmd** für das normale Spiel oder **Debug.cmd** für ein lokales Testspiel. In PowerShell geht es auch so

```powershell
.\Start.ps1
```

Wenn schon Node.js ab Version 22 installiert ist, kannst du auch direkt `node .\server.js` oder `node .\server.js --debug` ausführen. Falls Node fehlt, installiert das Startskript Node.js 24 über [fnm](https://github.com/Schniz/fnm). Falls auch fnm fehlt, installiere es einmal mit `winget install Schniz.fnm` und öffne PowerShell neu.

### Linux (Bash)

```bash
bash ./start.sh
```

Auch hier nutzt das Skript vorhandenes Node.js ab Version 22 oder richtet Node.js 24 über fnm ein. Falls fnm fehlt, folge der [Installationsanleitung für fnm](https://github.com/Schniz/fnm#installation), öffne ein neues Terminal und starte das Skript erneut. Für einen Test mit Bots nutze `bash ./start.sh --debug`.

### Updates

Beim Start sucht die portable Version automatisch nach einer neuen stabilen GitHub-Version, auch im Debugmodus. Der Server prüft die SHA-256-Prüfsumme, Paketdaten und wichtige Dateien, bevor er den Ordner `app` ersetzt. Die bisherige Version bleibt unter `previous`. Lass diese beiden Ordner für das Spiel reserviert. Wenn beim Austausch der Strom ausfällt und `app` fehlt, stellt der Starter `previous` wieder her. Ohne Netzwerk oder bei fehlgeschlagener Prüfung startet die vorhandene Version. Zum Entpacken von Updates nutzt das Spiel `tar` (bei aktuellen Windows- und Linux-Systemen üblicherweise enthalten).

| Option für das Startskript oder `node server.js` | Funktion |
| --- | --- |
| `--debug` | Lokales Spiel mit Bots auf 127.0.0.1 |
| `--auto-update` | Zusätzlich stündlich nach Updates suchen, wenn kein Raum offen ist |
| `--update` | Update prüfen und ggf. installieren, danach beenden |
| `--no-update` | Einmalig ohne Updateprüfung starten |
| `--help` oder `--version` | Hilfe oder Version anzeigen und beenden |

Öffne nach dem Start [localhost:3000](http://localhost:3000) auf dem Server. Zum gemeinsamen Spielen öffne auf **allen** Geräten die Netzwerkadresse des Rechners, z. B. `http://192.168.1.23:3000`. Damit zeigt auch der QR-Code auf die richtige Adresse. Für andere Ports setze vor dem Start in PowerShell `$env:PORT = '3001'` oder unter Linux `PORT=3001 bash ./start.sh`.

Das Lautsprechersymbol schaltet die Spieltöne auf deinem Gerät ein oder aus. Die Einstellung bleibt im Browser gespeichert. Sprachaufnahmen kannst du weiterhin unabhängig davon abspielen.

## Optional global npm installation

If you prefer an installed command, use Node.js 22+ and a writable global npm prefix.

```sh
npm install -g --ignore-scripts --engine-strict https://github.com/dermuedejones/crazywords2go/releases/latest/download/crazywords2go.tgz
crazywords2go
```

The global command checks for updates on startup and uses npm to update itself. Source checkouts use Git for updates. Enable automatic updates only if you trust the repository's release publishers.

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

Run `node server.js --debug` from the extracted ZIP folder (from source, `npm start -- --debug`). Open [http://127.0.0.1:3000](http://127.0.0.1:3000), choose **Testspiel mit Bots** and select 2–7 bots.

- **Schnelltest starten** simulates all players for six rounds. Two bots take about 40 seconds.
- **Selbst mitspielen** lets you try tiles, voice recording, guessing, reveal controls and scoring against bots. Reveals run faster in test rooms.

Debug mode binds to the loopback interface. Keep it separate from a public reverse proxy. For real-player testing, open a normal room in separate browser profiles.

## Development and releases

Run `npm ci`, `npm test` and `npm start`. GitHub Actions tests pushes to main and pull requests, then smoke-tests an offline install. From a clean main branch, run `npm version patch` and `git push origin main --follow-tags` for the next patch release. Alternatively, push a commit whose entire message is `Release v1.2.0` (substitute the actual package version) to main. Either that commit or a matching v-prefixed tag publishes the portable ZIP, npm archives and SHA256SUMS for the versioned tgz after the Linux and Windows tests pass.

This unofficial adaptation follows the 2020 Krazy Wordz rules by Dirk Baumann, Thomas Odenhoven and Matthias Schmitt. It uses 72 original family-friendly prompts and an approximate letter distribution with 27 vowels and 53 consonants. Players judge creativity and forbidden words themselves.
