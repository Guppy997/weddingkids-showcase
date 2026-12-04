# Quantensichere Verschlüsselung

Stand: Dezember 2026, App-Version 1.19.2

Die App verarbeitet personenbezogene Daten eines Unternehmens: das Team, Hochzeitspaare, Termine und die Zahl der betreuten Kinder. Seit Dezember 2026 ist die Verbindung zwischen App und Server quantensicher verschlüsselt. Dieses Dokument beschreibt, warum, was umgestellt wurde, was bewusst noch nicht quantensicher ist und wie sich das von außen nachprüfen lässt.

## Warum jetzt

Ein Quantencomputer, der heutige Verschlüsselung bricht, existiert noch nicht. Das Risiko besteht trotzdem schon heute: Wer den verschlüsselten Datenverkehr jetzt aufzeichnet, kann ihn entschlüsseln, sobald es einen solchen Rechner gibt (*harvest now, decrypt later*). Betroffen ist der Schlüsselaustausch beim Verbindungsaufbau. Er beruht bisher auf elliptischen Kurven, und genau die kann ein Quantencomputer mit dem Shor-Algorithmus brechen.

Daten, die in einigen Jahren noch schützenswert sind, müssen deshalb schon heute quantensicher übertragen werden.

Das **Bundesamt für Sicherheit in der Informationstechnik (BSI)** empfiehlt aus genau diesem Grund, frühzeitig auf Post-Quanten-Kryptografie umzustellen, und zwar **hybrid**, also in Kombination mit bewährten klassischen Verfahren (Technische Richtlinie BSI TR-02102). Sobald die Server-Software das unterstützte, wurde die Empfehlung deshalb kurzfristig mit einem eigenen Sicherheits-Update umgesetzt.

## Was umgestellt wurde

| Bereich | Vorher | Jetzt |
|---|---|---|
| HTTPS-Schlüsselaustausch (App ↔ Server) | X25519 | **X25519MLKEM768** (hybrid, quantensicher) |
| SSH-Schlüsselaustausch (Wartungszugang) | sntrup761x25519 | **mlkem768x25519** an erster Stelle (hybrid, quantensicher) |
| Betriebssystem | Ubuntu 24.04 LTS, OpenSSL 3.0 | **Ubuntu 26.04 LTS, OpenSSL 3.5** |
| TLS-Versionen | 1.2 und 1.3 (global standen noch 1.0 und 1.1) | nur **1.2 und 1.3**, überall |
| Root-Login per SSH | mit Schlüssel erlaubt | **verboten** |

**Hybrid** heißt: Der Schlüssel wird gleichzeitig klassisch (X25519) und mit dem standardisierten Post-Quanten-Verfahren ML-KEM-768 (NIST FIPS 203) ausgehandelt und aus beiden zusammengesetzt. Die Verbindung bleibt sicher, solange auch nur eines der beiden Verfahren hält. Das schützt gegen Quantencomputer und zugleich gegen mögliche Schwächen im noch jungen ML-KEM.

Am Code der App musste dafür nichts geändert werden. Den Schlüsselaustausch übernehmen nginx mit OpenSSL 3.5 auf dem Server und der Browser auf dem Handy. Aktuelle Browser bieten X25519MLKEM768 von sich aus an (Chrome und Edge ab 131, Firefox ab 132, Safari ab iOS/macOS 26). Ältere Browser verbinden sich weiter klassisch über X25519.

## Was ohnehin quantenfest ist

Symmetrische Verfahren und Hashes werden durch Quantencomputer nur geschwächt, nicht gebrochen: Der Grover-Algorithmus halbiert die effektive Schlüssellänge. Bei 256 Bit bleiben 128 Bit, das gilt weiterhin als sicher.

| Baustein | Verfahren | Einschätzung |
|---|---|---|
| Verschlüsselung der übertragenen Daten | AES-256-GCM bzw. ChaCha20-Poly1305 | quantenfest |
| Passwörter | bcrypt, Kostenfaktor 12 | quantenfest |
| Login-Tokens | HMAC-SHA256 (HS256) mit 256-Bit-Schlüssel | quantenfest |
| Einmal-Tickets für Live-Updates | 192 Bit Zufall, 60 Sekunden gültig | quantenfest |

## Was bewusst noch nicht quantensicher ist

- **Das TLS-Zertifikat** (Let's Encrypt, ECDSA P-256). Es gibt noch keine öffentlich vertrauten Zertifikate mit Post-Quanten-Signaturen. Das Risiko ist ein anderes als beim Schlüsselaustausch: Ein Zertifikat müsste im Moment der Verbindung gefälscht werden. Aufgezeichneter Verkehr lässt sich damit nicht nachträglich entschlüsseln. Sobald Let's Encrypt und die Browser ML-DSA-Zertifikate unterstützen, wird umgestellt.
- **Web-Push** (VAPID und Nachrichtenverschlüsselung nach RFC 8291, beide auf P-256). Der Standard kennt noch keine quantensichere Variante, und die Push-Dienste der Browser geben das Verfahren vor. Push-Nachrichten enthalten nur kurze Hinweise wie „Neue Anfrage“, keine Daten von Hochzeitspaaren.

## Begleitende Maßnahmen

- Alle ausstehenden Sicherheitsupdates eingespielt, automatische Sicherheitsupdates aktiv
- Ubuntu 26.04 LTS: Sicherheitsupdates bis 2031
- Wöchentliche Sicherung des gesamten Servers in der Cloud-Konsole, vor dem Upgrade zusätzlich eine manuelle Sicherung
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
