/**
 * Quantensichere Schicht für Web-Push.
 *
 * Web-Push selbst verschlüsselt nach RFC 8291 mit P-256 – das ist nicht
 * quantensicher, und der Standard kennt keine Alternative. Deshalb wird der
 * Inhalt vorher zusätzlich mit AES-256-GCM verschlüsselt. Den 256-Bit-Schlüssel
 * bekommt jedes Gerät beim Anmelden über HTTPS, also über den quantensicheren
 * Schlüsselaustausch X25519MLKEM768. AES-256 gilt als quantenfest.
 *
 * Wer die Push-Nachricht mitschneidet und später P-256 bricht, findet darin nur
 * AES-Chiffretext. Entschlüsselt wird im Service Worker (public/push-crypto.js).
 */
import { createCipheriv, randomBytes } from 'node:crypto';
import type { PushPayload } from './push.js';

/** Muss mit public/push-crypto.js übereinstimmen. */
export const PUSH_AAD = 'weddingkids-push-v1';
const KEY_BYTES = 32;
const IV_BYTES = 12;

/** Neuer Geräteschlüssel (32 Byte, base64url). */
export function newPushKey(): string {
  return randomBytes(KEY_BYTES).toString('base64url');
}

/** AES-256-GCM: Ergebnis ist base64url(IV ‖ Chiffretext ‖ Auth-Tag). */
export function encryptPushPayload(plaintext: string, keyB64: string): string {
  const key = Buffer.from(keyB64, 'base64url');
  if (key.length !== KEY_BYTES) throw new Error('Ungültiger Push-Schlüssel');
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(PUSH_AAD));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return Buffer.concat([iv, ct]).toString('base64url');
}

/**
 * Schalter PUSH_PQ (.env): "off" (Standard), "all" oder kommagetrennte
 * Account-IDs für einen Test mit einzelnen Personen. Zurück auf "off" und
 * Neustart = alles wie vorher.
 */
export function pqPushEnabledFor(userId: string, setting = process.env.PUSH_PQ ?? 'off'): boolean {
  const value = setting.trim();
  if (value === '' || value === 'off') return false;
  if (value === 'all') return true;
  return value.split(',').map(s => s.trim()).includes(userId);
}

/** Hinweis ohne Inhalt, für Geräte, die noch keinen Schlüssel haben. */
export const GENERIC_PUSH_BODY = 'Neue Nachricht – öffne die App.';

/**
 * Was tatsächlich an den Push-Dienst geht:
 * - Schalter aus: der Inhalt wie bisher
 * - Schalter an, Gerät hat Schlüssel: nur { pq } – Titel und Text verschlüsselt
 * - Schalter an, Gerät ohne Schlüssel: allgemeiner Hinweis ohne Daten
 */
export function buildPushBody(payload: PushPayload, userId: string, pqKey: string | null, setting?: string): string {
  if (!pqPushEnabledFor(userId, setting)) return JSON.stringify(payload);
  if (pqKey) return JSON.stringify({ pq: encryptPushPayload(JSON.stringify(payload), pqKey) });
  return JSON.stringify({ title: 'WeddingKids', body: GENERIC_PUSH_BODY, url: '/' });
}
