# Quantensichere Verschlüsselung

Stand: Dezember 2026, App-Version 1.19.2

Die App verarbeitet personenbezogene Daten eines Unternehmens: das Team, Hochzeitspaare, Termine und die Zahl der betreuten Kinder. Seit Dezember 2026 ist die Verbindung zwischen App und Server quantensicher verschlüsselt. Dieses Dokument beschreibt, warum, was umgestellt wurde, was bewusst noch nicht quantensicher ist und wie sich das von außen nachprüfen lässt.

## Warum jetzt

Ein Quantencomputer, der heutige Verschlüsselung bricht, existiert noch nicht. Das Risiko besteht trotzdem schon heute: Wer den verschlüsselten Datenverkehr jetzt aufzeichnet, kann ihn entschlüsseln, sobald es einen solchen Rechner gibt (*harvest now, decrypt later*). Betroffen ist der Schlüsselaustausch beim Verbindungsaufbau. Er beruht bisher auf elliptischen Kurven, und genau die kann ein Quantencomputer mit dem Shor-Algorithmus brechen.

Daten, die in einigen Jahren noch schützenswert sind, müssen deshalb schon heute quantensicher übertragen werden.

Das **Bundesamt für Sicherheit in der Informationstechnik (BSI)** hat seine Empfehlung zuletzt ausdrücklich wiederholt: Unternehmen, Behörden und Organisationen sollen **zügig und konsequent auf quantensichere Kryptografie umsteigen**. Neben dem Quantencomputer nennt das BSI einen zweiten Grund: die rasante Entwicklung von KI-Modellen in der Mathematik. Eine unmittelbare, großflächige Gefährdung der heute üblichen Verfahren sieht das BSI zwar nicht. Es sei aber nicht auszuschließen, dass Ergebnisse entstehen, die klassische Kryptografie gefährden, und die bisherigen Zeitpläne für die Umstellung müssten dann deutlich verkürzt werden. Anwendungen mit hohem Risiko sollen deshalb so früh wie möglich umgestellt werden.

Diese App verarbeitet sensible Firmendaten. Die Empfehlung wurde deshalb kurzfristig mit einem eigenen Sicherheits-Update umgesetzt, und zwar in den drei Schritten, die das BSI vorgibt:

1. **Kryptografische Abhängigkeiten inventarisieren:** Jede Stelle, an der die App oder der Server Kryptografie einsetzt, ist unten aufgelistet, vom Schlüsselaustausch über Passwörter und Tokens bis zu Web-Push.
2. **Risiko abschätzen:** Für jede Stelle steht dabei, ob sie quantenfest ist und was ein Angreifer im schlimmsten Fall erreichen könnte.
3. **Priorisieren und umsetzen:** Das größte Risiko war der Schlüsselaustausch, denn nur dort lässt sich heute mitgeschnittener Verkehr später entschlüsseln. Er wurde deshalb zuerst umgestellt. Was noch offen ist, steht mit Begründung unter „Was bewusst noch nicht quantensicher ist“.

Der hybride Ansatz passt auch zur KI-Sorge des BSI: Sollte ein neues mathematisches Ergebnis die elliptischen Kurven brechen, schützt weiter der ML-KEM-Anteil. Sollte umgekehrt das noch junge ML-KEM eine Schwäche zeigen, schützt weiter der klassische Anteil.

## Schritt 1 und 2: Inventar und Risiko

### Was ohnehin quantenfest ist

Symmetrische Verfahren und Hashes werden durch Quantencomputer nur geschwächt, nicht gebrochen: Der Grover-Algorithmus halbiert die effektive Schlüssellänge. Bei 256 Bit bleiben 128 Bit, das gilt weiterhin als sicher.

| Baustein | Verfahren | Einschätzung |
|---|---|---|
| Verschlüsselung der übertragenen Daten | AES-256-GCM bzw. ChaCha20-Poly1305 | quantenfest |
| Passwörter | bcrypt, Kostenfaktor 12 | quantenfest |
| Login-Tokens | HMAC-SHA256 (HS256) mit 256-Bit-Schlüssel | quantenfest |
| Einmal-Tickets für Live-Updates | 192 Bit Zufall, 60 Sekunden gültig | quantenfest |

### Was bewusst noch nicht quantensicher ist

- **Das TLS-Zertifikat** (Let's Encrypt, ECDSA P-256). Es gibt noch keine öffentlich vertrauten Zertifikate mit Post-Quanten-Signaturen. Das Risiko ist ein anderes als beim Schlüsselaustausch: Ein Zertifikat müsste im Moment der Verbindung gefälscht werden. Aufgezeichneter Verkehr lässt sich damit nicht nachträglich entschlüsseln. Sobald Let's Encrypt und die Browser ML-DSA-Zertifikate unterstützen, wird umgestellt.
- **Web-Push** (VAPID und Nachrichtenverschlüsselung nach RFC 8291, beide auf P-256). Der Standard kennt noch keine quantensichere Variante, und die Push-Dienste der Browser geben das Verfahren vor. Die Nachrichten sind auf dem Weg Ende-zu-Ende verschlüsselt: Der Push-Dienst des Browsers (Google, Apple, Mozilla) sieht nur Chiffretext. Sie enthalten aber Daten, nämlich den Namen des Paares, Datum und Ort einer Hochzeit, Namen aus dem Team sowie eine Vorschau von News und Abstimmungen mit bis zu 120 Zeichen. Wer diesen Chiffretext heute beim Push-Dienst mitschneidet, könnte ihn mit einem künftigen Quantencomputer lesen. Das ist ein Restrisiko. Es lässt sich ausschließen, indem Push-Nachrichten nur noch allgemeine Hinweise wie „Neue Anfrage“ enthalten und die Details erst in der App erscheinen.

## Schritt 3: Was umgestellt wurde

| Bereich | Vorher | Jetzt |
|---|---|---|
| HTTPS-Schlüsselaustausch (App ↔ Server) | X25519 | **X25519MLKEM768** (hybrid, quantensicher) |
| SSH-Schlüsselaustausch (Wartungszugang) | sntrup761x25519 | **mlkem768x25519** an erster Stelle (hybrid, quantensicher) |
| Betriebssystem | Ubuntu 24.04 LTS, OpenSSL 3.0 | **Ubuntu 26.04 LTS, OpenSSL 3.5** |
| TLS-Versionen | 1.2 und 1.3 (global standen noch 1.0 und 1.1) | nur **1.2 und 1.3**, überall |
| Root-Login per SSH | mit Schlüssel erlaubt | **verboten** |

**Hybrid** heißt: Der Schlüssel wird gleichzeitig klassisch (X25519) und mit dem standardisierten Post-Quanten-Verfahren ML-KEM-768 (NIST FIPS 203) ausgehandelt und aus beiden zusammengesetzt. Die Verbindung bleibt sicher, solange auch nur eines der beiden Verfahren hält. Das schützt gegen Quantencomputer und zugleich gegen mögliche Schwächen im noch jungen ML-KEM.

Am Code der App musste dafür nichts geändert werden. Den Schlüsselaustausch übernehmen nginx mit OpenSSL 3.5 auf dem Server und der Browser auf dem Handy. Aktuelle Browser bieten X25519MLKEM768 von sich aus an (Chrome und Edge ab 131, Firefox ab 132, Safari ab iOS/macOS 26). Ältere Browser verbinden sich weiter klassisch über X25519.

## Begleitende Maßnahmen

- Alle ausstehenden Sicherheitsupdates eingespielt, automatische Sicherheitsupdates aktiv
- Ubuntu 26.04 LTS: Sicherheitsupdates bis 2031
- Tägliche Sicherung der Datenbank auf dem Server und wöchentliche Sicherung des gesamten Servers in der Cloud-Konsole, vor dem Upgrade zusätzlich eine manuelle Sicherung
- Der Server startet nur mit einem Schlüssel für die Login-Tokens von mindestens 32 Zeichen
- `npm audit`: keine bekannten Lücken, Abhängigkeiten im Rahmen ihrer Hauptversion aktualisiert

## Nachprüfen

Mit OpenSSL ab Version 3.5 lässt sich von außen prüfen, welcher Schlüsselaustausch ausgehandelt wird:

```bash
echo | openssl s_client -connect <domain>:443 -tls1_3 -groups X25519MLKEM768:X25519 2>/dev/null \
  | grep "Negotiated TLS1.3 group"
# → Negotiated TLS1.3 group: X25519MLKEM768
```

Für SSH zeigt `ssh -v <server>` die Zeile `kex: algorithm: mlkem768x25519-sha256` (ab OpenSSH 10 auf beiden Seiten).

Im Browser zeigen die Entwicklertools den Austausch unter **Sicherheit** (Chrome: „Key exchange X25519MLKEM768“).
