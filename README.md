# Crazy Words 2 Go

Ein Wortspiel für 3–8 Personen. Ein Rechner startet den Server, alle anderen spielen im Browser auf ihrem eigenen Gerät.

Tippe auf das gelbe Logo oder auf **Über das Spiel · Versionsverlauf** auf der Startseite. Dort findest du die laufende Version und den [Versionsverlauf seit v1.0.0](CHANGELOG.md). Die Einträge sind auch ohne Internet lesbar. Jeder Eintrag verlinkt auf die passende Veröffentlichung bei GitHub.

## Offene Spiele

Neue Räume sind **privat**. Teile den Code, den Link oder den QR-Code mit deiner Gruppe. Wer den Code kennt, kann in der Lobby beitreten.

Aktiviere **Öffentlicher Raum**, damit alle auf demselben Server den Raum unter **Offene Spiele** finden können. Die Spielleitung kann die Sichtbarkeit auch in der Lobby ändern. Zum Mitspielen gibst du deinen Namen ein und tippst bei einem Spiel auf **Beitreten**.

Die Liste aktualisiert sich alle fünf Sekunden. Sie zeigt den Raumcode, die Anzahl der Mitspieler, die gewählten Sets und gegebenenfalls den Testmodus oder den Filter für rote Karten. Namen und Profilbilder sieht man erst nach dem Beitritt. Volle Räume und laufende Partien verschwinden aus der Liste. Meldet sich der Browser der Spielleitung 90 Sekunden lang nicht mehr beim Server, wird der Raum bis zur Rückkehr der Spielleitung ausgeblendet.

## Gäste im WLAN oder per WireGuard einladen

In der Lobby ändert **Adresse für Gäste** den QR-Code und den Link unter **Link kopieren** gleichzeitig. Die Auswahl erscheint, sobald mehrere Adressen verfügbar sind. Mit Pi2help ab 1.12 kannst du einen einzigen Link wie `http://words.home.arpa/?room=ABCDE` mit Gästen im WLAN und im VPN teilen. Der Raumcode bleibt gleich.

| Auswahl | Wann passt sie? |
| --- | --- |
| **Automatisch** | Das Spiel bevorzugt die von Pi2help bestätigte gemeinsame Adresse mit demselben Protokoll (HTTP oder HTTPS). Sonst übernimmt es die Browseradresse. Auf dem Server selbst verwendet es bei `localhost` möglichst die Heimnetzadresse. |
| **LAN + VPN** | Die Gäste verwenden den Pi als DNS-Server im Heimnetz oder im aktiven Tunnel. Beide Gruppen öffnen dieselbe HTTP-Adresse. |
| **LAN + VPN · HTTPS** | HTTPS ist in Pi2help eingerichtet und alle Empfänger vertrauen der privaten Zertifizierungsstelle. Die Einladung verwendet denselben Namen mit `https://`. |
| **Diese Adresse** | Du möchtest die aktuelle Browseradresse teilen, falls „Automatisch“ einen anderen Namen wählt. |
| **Heimnetz** | Die Gäste sind im selben WLAN wie der Pi. Das Spiel verwendet die in Pi2help hinterlegte Adresse. |
| **VPN · Name** | Die Gäste haben WireGuard aktiviert und nutzen Pi2help als DNS-Server. |
| **VPN · IP** | Der Tunnel ist aktiv, aber der Name funktioniert nicht. Der Link führt direkt zu `http://10.77.0.1:18081/`. |

Für **LAN + VPN** aktiviere in Pi2help unter **Einstellungen → Lokale Namen** LAN-DNS und prüfe die Nginx-Route für Crazy Words. Nginx nimmt im Heimnetz Anfragen auf Port 80 an und leitet sie standardmäßig an `127.0.0.1:3000` weiter. Im VPN führt derselbe Name zum Spiele-Gateway. Die Spielleitung kann die Lobby unter der bisherigen Adresse offen lassen. Die Einladung wird auch nach dem Umbenennen automatisch aktualisiert.

Der QR-Code enthält nur die Spieladresse mit dem Raumcode. Gäste brauchen für den Zugriff von unterwegs ein eigenes, aktives WireGuard-Profil. Bei pausiertem Tunnel funktioniert der gemeinsame Name weiterhin im Heimnetz. Lass den Spielport am Router geschlossen.

## Raumchat

In der Lobby, während der Partie und am Spielende bleibt die **Chatleiste** unten sichtbar. Auf dem Handy tippst du ins Schreibfeld. Mit einer Tastatur kannst du vom Spielfeld aus direkt losschreiben. **Enter** sendet die Nachricht, **Esc** verlässt das Schreibfeld. Andere Eingabefelder und Auswahllisten behalten ihre Tastatursteuerung.

Die Leiste zeigt je nach Platz bis zu drei Nachrichten mit Namen und Profilbild. Scrolle direkt in der Leiste zurück, um ältere Beiträge zu lesen. Neue Nachrichten verschieben dabei deine Leseposition nicht. Der gelbe Pfeil bringt dich wieder ans Ende. Mit dem kleinen Pfeil rechts kannst du die Leiste auf eine Zeile verkleinern. Der Browser merkt sich deine Wahl.

Über die **Sprechblase** öffnest du den Verlauf bei der ersten ungelesenen Nachricht. Die Zahl zeigt an, wie viele neue Nachrichten von anderen noch auf dich warten. Tippst du direkt auf eine Vorschau oder eine Sprechblase am Tisch, öffnet sich die passende Stelle im Verlauf. Auch in den Spielregeln, der Set-Auswahl und der Profilbearbeitung siehst du die neueste Nachricht.

Mit dem **Smiley** fügst du ein Emoji an der Schreibposition ein. Erst wenn du auf Senden tippst, sehen es die anderen. Dein Entwurf bleibt beim Wechsel der Ansicht und beim Schließen des Verlaufs erhalten. Eine Nachricht darf bis zu 300 Zeichen lang sein.

## Spielen auf dem Handy

Am Spieltisch führt dich die gelbe Taste rechts unten direkt zur aktuellen Aufgabe. Beim Tippen zeigt die Auswahlliste neben jeder Nummer auch die Aufgabe. Deine eigene Aufgabe ist gelb markiert. Im Querformat stehen auf breiteren Handys die Aufgaben und Tipps in der Kartenansicht nebeneinander.

Der Server hält die letzten 80 Nachrichten pro Raum im Arbeitsspeicher. Wer später beitritt, sieht nur Nachrichten ab dem eigenen Beitritt. Bei einer Revanche bleibt der Chat bestehen. Wenn der Raum gelöscht oder der Server neu gestartet wird, endet auch der Chat.

## Zurück ins Spiel auf dem Handy

Das Handy kann den Browser im Hintergrund pausieren. Die Partie läuft auf dem Server weiter. Öffne wieder **denselben Tab**. Er fragt sofort den aktuellen Spielstand und die verpassten Chatnachrichten ab.

- **Verbunden** oder **Spielstand aktuell** bedeutet, dass der Server den Spielstand bestätigt hat.
- Bei **Verbindung wird geprüft** oder **Verbinde erneut** versucht das Spiel automatisch, den Server zu erreichen. Prüfe bei einem lokalen Spiel, ob du noch im selben WLAN bist.
- **Wieder verbunden** bestätigt, dass der Abgleich nach einem Ausfall geklappt hat. Prüfe vor dem erneuten Senden, ob dein Wort, dein Tipp oder deine Nachricht schon angekommen ist.

Beim normalen App-Wechsel bleiben Entwürfe im Tab erhalten. Wenn das Handy die Seite vollständig neu lädt, können ungesendete Eingaben verloren gehen. Nach zwei Stunden ohne Aktivität aller Personen im Raum oder nach einem Serverneustart endet die Sitzung.

## Noch eine Partie?

Nach der sechsten Runde tippt jede Person, die weiterspielen möchte, auf **Nochmal spielen**. Der Endstand zeigt, auf wen ihr noch wartet. Bis zum Start kannst du deine Zusage zurückziehen. Wenn du aufhören möchtest, wähle **Raum verlassen**. Verlässt die Spielleitung den Raum, übernimmt die nächste Person.

Sobald alle, die bleiben, zugesagt haben, startet die nächste Partie im selben Raum. Die Punkte gehen auf null, die Karten werden neu gemischt und das Auflösungstempo bleibt erhalten. Bots spielen automatisch wieder mit. Bleiben weniger als drei Plätze besetzt, geht es zum Einladen zurück in die Lobby. Die Spielleitung kann auch direkt **Zur Lobby** wählen, um die Einstellungen zu ändern.

## Aufgabensets

Tippe unter deinem Namen auf **Aufgabensets**, bevor du **Raum erstellen** oder **Testspiel mit Bots** wählst. Das **Basisset** ist vorausgewählt. Du kannst es abwählen, jedes Set einzeln spielen oder mehrere mischen. Tippe auf **Karten übernehmen**, um die Auswahl zu speichern.

| Set | Karten | Beispiel |
| --- | ---: | --- |
| Basisset | 127 | Polnischer Kraftausdruck |
| Bunter Mix | 72 | Ein Wecker für Tiefschläfer |
| Zauberwelt | 60 | Das Flüstern eines magischen Spiegels |
| Weltraum | 60 | Ein Taxi zum Saturn |
| Küchenchaos | 60 | Name für einen zahmen Sauerteig |

Das Basisset enthält die bisher erfassten 127 von 168 Karten. Die Anleitung empfiehlt, bei einer Partie mit Kindern die rot unterstrichenen Aufgaben auszusortieren. Mit **Rote Karten auslassen** entfallen die 22 anhand der Fotos als rot eingestuften Aufgaben. Im Basisset bleiben dann 105 Karten. Einzelne Linien waren auf den Fotos blass.

Alle im Raum sehen in der Lobby die gewählten Sets. Nur die Spielleitung kann die Auswahl bis zum Start ändern. Der Server mischt die ausgewählten Karten für alle sechs Runden und zieht jede Aufgabe höchstens einmal pro Partie. **Nochmal spielen** behält die Auswahl bei.

Jede Runde erhält jede Person drei Vokale und sechs Konsonanten. Ä, Ö und Ü zählen als eigene Vokale, Y als Konsonant. Die verwendete Verteilung ergibt 81 Plättchen mit 27 Vokalen und 54 Konsonanten.

## Tischansicht und Profilbild

Über **Tisch** oben wechselst du jederzeit zwischen der klassischen Kartenansicht und dem gemeinsamen Spieltisch. Die Auswahl gilt nur für deinen Browser. Du sitzt immer unten. Am Tisch zeigen **…** und **✓**, wer noch überlegt und wer fertig ist. Bei der Auflösung erscheinen die Tipps nacheinander an den Plätzen. Der gelbe Ring markiert die Person, deren Wort gerade dran ist.

Wähle vor dem Beitritt **Avatar ändern** oder tippe später auf dein Bild oben oder an deinem Platz. Kombiniere acht Tiere und acht Hintergrundfarben mit Krone, Brille oder Schleife. Mit **Foto wählen** kannst du auch ein eigenes Bild verwenden. Nach **Speichern** sehen alle im Raum deine Änderung. Mit **Foto entfernen** und **Speichern** wechselst du zurück zum Tier.

### Dein Profil im Browser

Beim Erstellen oder Betreten eines Raums merkt sich der Browser deinen Namen und deinen Avatar samt Profilfoto. Änderungen über **Speichern** übernimmt er sofort. Bei deinem nächsten Besuch ist dein Profil schon ausgefüllt, auch wenn du den Browser zwischendurch geschlossen hast. Über **Profil löschen** auf der Startseite entfernst du es aus diesem Browser. Tischansicht und Ton bleiben separat gespeichert.

Öffne das Spiel dafür immer im selben Browser unter derselben Adresse. Zum Beispiel haben `http://raspberrypi.local:3000` und die IP-Adresse des Pi jeweils eigene Profile. Das Löschen der Websitedaten oder Schließen eines privaten Browserfensters kann das Profil entfernen. Der Zugang zu einer laufenden Partie bleibt an die Sitzung im jeweiligen Tab gebunden.

Bei einem Foto (JPEG, PNG, WebP oder AVIF bis 10 MB) speichert und überträgt dein Browser nur einen mittigen Ausschnitt von 160 × 160 Pixeln. Alle im jeweiligen Raum sehen das Bild. Der Server hält es im Arbeitsspeicher, bis du das Foto ersetzt oder entfernst, den Raum über **Raum verlassen** verlässt oder der Raum gelöscht wird.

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

## Raspberry Pi als dauerhafter Spielserver

Führe diesen Befehl auf dem Pi aus, zum Beispiel per SSH. Du brauchst Raspberry Pi OS mit systemd (empfohlen ab Bookworm), `curl`, Internet und `sudo`. Beende vorher einen eventuell schon laufenden Spielserver auf Port 3000.

```bash
curl -fsSL https://raw.githubusercontent.com/dermuedejones/crazywords2go/main/scripts/install-raspberry-pi.sh -o install-raspberry-pi.sh && sudo bash ./install-raspberry-pi.sh
```

Der [Installer](scripts/install-raspberry-pi.sh) prüft die heruntergeladene Release-ZIP mit SHA-256 und startet `crazywords2go.service` unter einem eigenen Benutzer. Öffne auf allen Geräten im selben WLAN die angezeigte Adresse, zum Beispiel `http://192.168.1.23:3000`. Bei einem Pi mit dem Standardnamen und funktionierendem mDNS geht auch [raspberrypi.local:3000](http://raspberrypi.local:3000). Du kannst das Terminal danach schließen.

- **Autostart und Updates** — systemd startet den Server beim Booten und nach einem Absturz. Das Spiel prüft beim Start und danach stündlich bei leerem Server auf GitHub-Updates. Bei einem Netzwerkausfall startet die installierte Version.
- **Node.js** — Der Dienst nutzt systemweit installiertes Node.js ab Version 22. Sonst lädt der Installer die geprüfte Node.js-Binärdatei nach `/opt/crazywords2go/bin/node` (64 Bit mit Node 24, 32 Bit ab ARMv7 mit Node 22). Es sind weder npm noch fnm oder ein GitHub-Login erforderlich. Die Spielupdates aktualisieren Node.js selbst nicht.
- **Eigene ZIP** — Ab v1.3.0 liegt der Installer auch in der ZIP. Nach dem Entpacken kannst du mit `sudo bash ./CrazyWords2Go/install-raspberry-pi.sh ./CrazyWords2Go.zip` die lokale Release-ZIP für die Erstinstallation verwenden. Ein erneuter Aufruf behält das Spiel in `/var/lib/crazywords2go/CrazyWords2Go`, deine Einstellungen und einen laufenden Server bei.

### Dienst verwalten

```bash
sudo systemctl status crazywords2go        # Status prüfen
sudo journalctl -u crazywords2go -n 30 -f  # Adressen und laufende Meldungen anzeigen
sudo systemctl disable --now crazywords2go # Stoppen und Autostart ausschalten
sudo systemctl enable --now crazywords2go  # Wieder einschalten
```

Für einen anderen Port oder den Testmodus öffne mit `sudo nano /etc/default/crazywords2go` die Einstellungen. Standardmäßig stehen dort `PORT=3000` und `OPTIONS="--auto-update"`. Für Testspiele mit Bots und weiteren Geräten setze `OPTIONS="--auto-update --debug"`. Übernimm Änderungen mit `sudo systemctl restart crazywords2go`, sobald alle Partien beendet sind. Ein Neustart löscht offene Räume und Aufnahmen.

### Serverstatus für Pi2help

Mit `curl -fsS http://127.0.0.1:3000/api/health` prüfst du direkt auf dem Pi, ob der Spielserver antwortet. Passe bei Bedarf den Port an. `GET /api/health` ist nur lokal verfügbar und liefert ausschließlich `app` (`crazywords2go`), `status` (`ok`), die laufende `version` und die Prozesslaufzeit in Sekunden (`uptimeSeconds`).

Ab Pi2help 1.10 fragt der Spielserver `http://127.0.0.1:8088/api/vpn-links` ab. Eine sichtbare Lobby prüft die Adressen beim Öffnen und alle 15 Sekunden. Verwende bei einem anderen Hub-Port z. B. `PI2HELP_PORT=8090` in `/etc/default/crazywords2go` (1024–65535). Der Spielserver folgt keinen Weiterleitungen, wartet höchstens 900 ms und speichert das Ergebnis fünf Sekunden. Ohne Pi2help funktionieren die aktuelle Browseradresse und die lokalen Netzwerkadressen weiterhin.

Über `GET /api/share-addresses` können Gäste die Spieladresse fürs Heimnetz (`lan`), die gemeinsamen Adressen (`shared`, `https`) sowie die aktiven VPN-Adressen (`dns`, `ip`) abrufen. Fehlende Adressen sind `null`. Wähle in Pi2help als Spieladresse eine HTTP(S)-Adresse ohne Pfad oder Anmeldedaten. Die Liste der Netzwerkschnittstellen bleibt dem lokalen Browser vorbehalten.

## ZIP manuell entpacken und starten

[**CrazyWords2Go.zip herunterladen**](https://github.com/dermuedejones/crazywords2go/releases/latest/download/CrazyWords2Go.zip)

Entpacke die ZIP vollständig in einen neuen, beschreibbaren Ordner. Öffne den Ordner mit `Start.ps1`, `start.sh` und `server.js`. Die ZIP enthält alle Spielabhängigkeiten. Du brauchst weder npm noch einen GitHub-Login. Das separate GitHub-Archiv „Source code (zip)“ enthält nur den Quellcode.

Wer bisher den Ordner `package` aus einer alten Version verwendet hat, beendet den alten Server mit **Strg+C** und entpackt einmal die neue ZIP. Lass den alten Ordner unangetastet. Laufende Partien sind nur im Arbeitsspeicher gespeichert.

### Windows (PowerShell)

Doppelklick auf **Start.cmd** für das normale Spiel oder **Debug.cmd** für ein Testspiel mit Freunden und Bots. In PowerShell geht es auch so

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
| `--debug` | Testspiele mit Bots und weiteren Geräten im Netzwerk |
| `--local` | Zugriff auf diesen Rechner beschränken, auch zusammen mit `--debug` |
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
2. Enter a name, select decks under **Aufgabensets** and choose **Raum erstellen**. Share the QR code, invitation link or five-letter code. Rooms are private by default. Switch on **Öffentlicher Raum** to let anyone on this server join from **Offene Spiele** while the lobby has space. The first player hosts the game. Keep your browser tab open. Refreshing it restores the session.
3. Pick letters for your secret prompt. Optionally select **Aussprache aufnehmen** to record up to five seconds out of earshot. Preview or delete the clip before submitting. **Noch am Erfinden** and **Noch am Tippen** list the players who still need to submit.
4. Before starting, choose the reveal pace under **Auflösung**. After everyone votes, the default shows the word for ten seconds, each new guess for five seconds and the solution for ten seconds. The host can pause, resume or step forward. Tap **Aussprache anhören** during the reveal or replay clips on the scoreboard. The host starts the next round from there.
5. The highest score after six rounds wins. Ties are shared. Open **Spielregeln** for the full German instructions.
6. Tap **Nochmal spielen** to play again or **Raum verlassen** to leave. Once everyone staying agrees, a new game starts with the same settings. If fewer than three players remain, the room returns to the lobby for invitations.

### Voice clips on phones

- **HTTP on a private Wi-Fi network** — Tap **Aussprache aufnehmen** to request the phone's recorder. Some browsers open only a file picker. In that case, record a voice memo, save it to Files and use **Audiodatei wählen**. The browser must support the file format.
- **HTTPS or localhost** — Supported browsers record directly with microphone permission. If access fails, use the audio file option.

Choose a short recording up to 5 MB. The browser converts the first five seconds locally. You can listen to or delete the clip before **Wort abgeben** sends it. The original file stays on the device. HTTP traffic is unencrypted, so use it only on a trusted network.

For remote play, put a single server process behind a trusted HTTPS reverse proxy with access controls for your group. Allow JSON requests of at least 216 KB. GitHub Pages cannot host the game server.

In a room, type directly from the board or tap the chat bar at the bottom. Press **Enter** to send. Incoming messages appear in the bar and briefly beside the sender in table view. Tap a preview or speech bubble for the full conversation. You can see up to 80 messages sent since you joined.

The server holds rooms, chat messages and recordings in memory. The same browser tab checks the game state and catches up on missed messages when you return. **Wieder verbunden** confirms that the server responded after a connection loss.

Only players in that room can retrieve a clip during its word reveal or on that round's scoreboard. Starting another round, resetting the game or expiring the room clears its clips. Rooms expire after two hours without authenticated requests. Visible tabs keep polling. Restarting clears all rooms. If someone loses their session, the host can cancel the game and start a fresh room.

## Testspiel mit Freunden und Bots

Starte **Debug.cmd** unter Windows oder `bash ./start.sh --debug` unter Linux. Auch `node server.js --debug` funktioniert. Wie beim normalen Spiel ist der Server im Netzwerk erreichbar. Für ein rein lokales Testspiel nutze `node server.js --debug --local`.

1. Öffne das Spiel, gib deinen Namen ein und wähle **Testspiel mit Bots**.
2. Teile den QR-Code oder den Link aus der Lobby. Bei mehreren Netzwerkadressen wähle die IP im gemeinsamen WLAN. Alternativ öffnen alle die Netzwerkadresse aus der Konsole und geben den Raumcode ein. Für Gäste übers Internet verwende eine erreichbare, geschützte HTTPS-Adresse und öffne das Spiel selbst über diese Adresse.
3. Warte, bis alle Gäste in der Lobby sind. Die Spielleitung wählt die Zahl der Bots und das Tempo. Mit Menschen und Bots zusammen sind 3–8 Plätze möglich. Bei zwei Menschen genügt ein Bot.
4. Wähle **Spiel starten**. Wenn du allein bist, kannst du alternativ mit **Schnelltest ohne Mitspieler** sechs Runden in etwa 40 Sekunden simulieren (mit zwei Bots).

### Tempo der Auflösung

| Einstellung | Wort vorlesen | Abstand zwischen Tipps | Lösung ansehen |
| --- | --- | --- | --- |
| Entspannt (Standard) | 10 s | 5 s | 10 s |
| Klassisch | 7 s | 2,5 s | 5 s |
| Manuell | Weiter | Weiter | Weiter |

Die Auswahl gilt für normale Partien und Testspiele mit echten Spielern. Im manuellen Modus entscheidet die Spielleitung mit **Weiter**, wann der nächste Schritt erscheint. **Automatik** schaltet für den Rest der Runde auf das entspannte Tempo. In der nächsten Runde startet die Auflösung wieder manuell.

## Development and releases

Run `npm ci`, `npm test` and `npm start`. GitHub Actions tests pushes to main and pull requests, then smoke-tests an offline install.

For a patch release, run `npm version patch --no-git-tag-version`. Add a new section at the top of [CHANGELOG.md](CHANGELOG.md) using `## vX.Y.Z · YYYY-MM-DD · Kurzbeschreibung` with the UTC release date and plain German bullet points starting with `- `. Run `npm test` to check the history against the package version.

Commit the changelog and both package files with the exact message `Release vX.Y.Z` (substitute the new version) and push to main. Alternatively, use a regular commit and push a matching v-prefixed tag. Once Linux and Windows tests pass, GitHub Actions publishes the portable ZIP, npm archives and SHA256SUMS for the versioned tgz. The game and GitHub release notes both use the same changelog.

This unofficial adaptation follows the 2020 Krazy Wordz rules by Dirk Baumann, Thomas Odenhoven and Matthias Schmitt. The base prompts were transcribed from the supplied card photos. The other four sets contain original prompts. Players judge creativity and forbidden words themselves.

Decks use UTF-8 text with one prompt per line. A leading `* ` marks a red underline. The original 72 prompts in `prompts.txt` form **Bunter Mix**. The other sets live in `sets/`. Every set needs at least 48 unmarked cards for six rounds with eight players. Prompts must be unique across sets.
