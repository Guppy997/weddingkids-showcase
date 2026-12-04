// Entschlüsselt die quantensichere Schicht von Push-Nachrichten (AES-256-GCM).
// Gegenstück zu src/server/lib/pushCrypto.ts. Wird vom Service Worker per
// importScripts geladen und von den Tests direkt importiert.
// Den Geräteschlüssel legt die App (src/lib/push.ts) in IndexedDB ab.

globalThis.WK_PUSH_DB = 'weddingkids-push';
globalThis.WK_PUSH_STORE = 'keys';

function wkBase64UrlToBytes(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}

/** Liefert das entschlüsselte Payload-Objekt oder wirft einen Fehler. */
globalThis.WK_decryptPush = async function (pq, keyB64) {
  const key = await crypto.subtle.importKey('raw', wkBase64UrlToBytes(keyB64), 'AES-GCM', false, ['decrypt']);
  const buf = wkBase64UrlToBytes(pq);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buf.slice(0, 12), additionalData: new TextEncoder().encode('weddingkids-push-v1') },
    key,
    buf.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(plain));
};

/** Gespeicherten Geräteschlüssel lesen ({ endpoint, key } oder null). */
globalThis.WK_readPushKey = function () {
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(globalThis.WK_PUSH_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(globalThis.WK_PUSH_STORE);
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        try {
          const get = req.result.transaction(globalThis.WK_PUSH_STORE).objectStore(globalThis.WK_PUSH_STORE).get('current');
          get.onsuccess = () => resolve(get.result || null);
          get.onerror = () => resolve(null);
        } catch { resolve(null); }
      };
    } catch { resolve(null); }
  });
};
