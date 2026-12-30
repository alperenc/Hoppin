// Supabase auth-js expects WebCrypto for PKCE. ExpoAuthSession already bundles
// the native ExpoCrypto module on both iOS and Android. Install only the
// missing PKCE primitives, rather than permitting auth-js's Math.random/plain
// fallbacks on runtimes without browser WebCrypto.
type IntegerArray = Uint8Array | Uint32Array;
type DigestAlgorithm = string | { name: string };
type PkceCrypto = {
  getRandomValues?: (array: IntegerArray) => IntegerArray;
  subtle?: {
    digest?: (algorithm: DigestAlgorithm, data: BufferSource) => Promise<ArrayBuffer>;
  };
};

type PkceRuntime = {
  crypto?: PkceCrypto;
  TextEncoder?: unknown;
  btoa?: unknown;
};

export type NativePkceCrypto = {
  getRandomValues: (array: IntegerArray) => unknown;
  digest: (algorithm: 'SHA-256', output: Uint8Array, data: Uint8Array) => void;
};

// Auth-js consumes the digest as a byte string when encoding its challenge.
// React Native runtimes without a browser btoa can still encode Latin-1 bytes.
function encodeBase64Bytes(input: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  for (let i = 0; i < input.length; i += 3) {
    const a = input.charCodeAt(i);
    const hasB = i + 1 < input.length, hasC = i + 2 < input.length;
    const b = hasB ? input.charCodeAt(i + 1) : 0;
    const c = hasC ? input.charCodeAt(i + 2) : 0;
    if (a > 255 || b > 255 || c > 255) throw new Error('Invalid base64 byte string.');
    output += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)] +
      (hasB ? alphabet[((b & 15) << 2) | (c >> 6)] : '=') + (hasC ? alphabet[c & 63] : '=');
  }
  return output;
}

export function ensureNativeOAuthCrypto(runtime: PkceRuntime, getNative: () => NativePkceCrypto) {
  if (typeof runtime.TextEncoder !== 'function') {
    throw new Error('Secure sign-in is unavailable on this device.');
  }
  if (typeof runtime.btoa !== 'function') {
    try {
      Object.defineProperty(runtime, 'btoa', { configurable: true, value: encodeBase64Bytes });
    } catch {
      throw new Error('Secure sign-in is unavailable on this device.');
    }
  }

  const current = runtime.crypto;
  if (typeof current?.getRandomValues === 'function' && typeof current?.subtle?.digest === 'function') return;

  try {
    const native = getNative();
    if (typeof native.getRandomValues !== 'function' || typeof native.digest !== 'function') throw new Error();

    const crypto = current ?? {};
    if (typeof crypto.getRandomValues !== 'function') {
      Object.defineProperty(crypto, 'getRandomValues', {
        configurable: true, value: (array: IntegerArray) => {
          native.getRandomValues(array);
          return array;
        },
      });
    }
    if (typeof crypto.subtle?.digest !== 'function') {
      const subtle = crypto.subtle ?? {};
      Object.defineProperty(subtle, 'digest', {
        configurable: true, value: async (algorithm: DigestAlgorithm, data: BufferSource) => {
          const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
          if (name !== 'SHA-256') throw new Error('Unsupported digest algorithm.');
          const bytes = ArrayBuffer.isView(data)
            ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
            : new Uint8Array(data);
          const output = new Uint8Array(32);
          native.digest('SHA-256', output, bytes);
          return output.buffer;
        },
      });
      if (!crypto.subtle) Object.defineProperty(crypto, 'subtle', { configurable: true, value: subtle });
    }
    if (!current) Object.defineProperty(runtime, 'crypto', { configurable: true, value: crypto });

    if (typeof runtime.crypto?.getRandomValues !== 'function' || typeof runtime.crypto?.subtle?.digest !== 'function') {
      throw new Error();
    }
  } catch {
    throw new Error('Secure sign-in is unavailable on this device.');
  }
}
