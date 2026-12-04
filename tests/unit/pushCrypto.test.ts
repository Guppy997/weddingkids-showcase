import { describe, it, expect } from 'vitest';
import { newPushKey, encryptPushPayload, pqPushEnabledFor, buildPushBody, GENERIC_PUSH_BODY } from '../../src/server/lib/pushCrypto';

// Derselbe Code, den der Service Worker per importScripts lädt
await import('../../public/push-crypto.js');
const decrypt = (globalThis as unknown as { WK_decryptPush: (pq: string, key: string) => Promise<unknown> }).WK_decryptPush;

const payload = { title: 'Du wurdest eingeteilt', body: 'Anna & Ben – Sa., 12.06. in Köln', url: '/', tag: 'w1' };

describe('Quantensichere Push-Schicht', () => {
  it('Geräteschlüssel haben 256 Bit und sind jedes Mal neu', () => {
    const a = newPushKey();
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(newPushKey()).not.toBe(a);
  });

  it('der Service Worker entschlüsselt, was der Server verschlüsselt', async () => {
    const key = newPushKey();
    const pq = encryptPushPayload(JSON.stringify(payload), key);
    expect(await decrypt(pq, key)).toEqual(payload);
  });

  it('mit falschem Schlüssel schlägt das Entschlüsseln fehl', async () => {
    const pq = encryptPushPayload(JSON.stringify(payload), newPushKey());
    await expect(decrypt(pq, newPushKey())).rejects.toThrow();
  });

  it('veränderte Nachrichten werden erkannt', async () => {
    const key = newPushKey();
    const bytes = Buffer.from(encryptPushPayload(JSON.stringify(payload), key), 'base64url');
    bytes[bytes.length - 1] ^= 1;
    await expect(decrypt(bytes.toString('base64url'), key)).rejects.toThrow();
  });

  it('gleicher Inhalt ergibt jedes Mal anderen Chiffretext', () => {
    const key = newPushKey();
    expect(encryptPushPayload('x', key)).not.toBe(encryptPushPayload('x', key));
  });
});

describe('Schalter PUSH_PQ', () => {
  it('ist standardmäßig aus', () => {
    expect(pqPushEnabledFor('u1', 'off')).toBe(false);
    expect(pqPushEnabledFor('u1', '')).toBe(false);
  });

  it('gilt für alle oder für einzelne Accounts', () => {
    expect(pqPushEnabledFor('u1', 'all')).toBe(true);
    expect(pqPushEnabledFor('u1', 'u2, u1')).toBe(true);
    expect(pqPushEnabledFor('u3', 'u2,u1')).toBe(false);
  });
});

describe('Was an den Push-Dienst geht', () => {
  it('Schalter aus: Inhalt wie bisher', () => {
    expect(JSON.parse(buildPushBody(payload, 'u1', newPushKey(), 'off'))).toEqual(payload);
  });

  it('Schalter an, Gerät mit Schlüssel: kein Klartext', async () => {
    const key = newPushKey();
    const body = buildPushBody(payload, 'u1', key, 'all');
    expect(body).not.toContain('Anna');
    expect(body).not.toContain('Köln');
    expect(await decrypt(JSON.parse(body).pq, key)).toEqual(payload);
  });

  it('Schalter an, Gerät ohne Schlüssel: nur allgemeiner Hinweis', () => {
    const body = JSON.parse(buildPushBody(payload, 'u1', null, 'all'));
    expect(body.body).toBe(GENERIC_PUSH_BODY);
    expect(JSON.stringify(body)).not.toContain('Anna');
  });
});
