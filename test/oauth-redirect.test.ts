import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { parseNativeOAuthRedirect, parseWebOAuthRedirect, assertNativePkceHandoff } from '../src/lib/oauthRedirect';
import { ensureNativeOAuthCrypto } from '../src/lib/nativeOAuthCrypto';

const callback = 'hoppin://auth';
const oauthLink = (method = 's256', target = callback, challenge = 'a'.repeat(43)) =>
  'https://example.supabase.co/auth/v1/authorize?' + new URLSearchParams({
    provider: 'google', redirect_to: target, code_challenge_method: method, code_challenge: challenge,
  }).toString();

describe('native OAuth callback boundary', () => {
  it('accepts the exact app callback with a single query authorization code', () => {
    expect(parseNativeOAuthRedirect(callback + '?code=example-code', callback)).toEqual({ kind: 'code', code: 'example-code' });
  });
  it.each([
    'https://hoppin-psi.vercel.app/auth?code=example',
    'other://auth?code=example',
    'hoppin://other?code=example',
    'hoppin://auth.evil?code=example',
    'hoppin://auth@evil?code=example',
    'hoppin://auth:444?code=example',
    'hoppin://auth/path?code=example',
    'hoppin:///auth?code=example',
    'hoppin://auth/?code=example',
    'hoppin://auth/../?code=example',
    'not a URL',
  ])('rejects an unexpected callback (%s)', (url) => {
    expect(() => parseNativeOAuthRedirect(url, callback)).toThrow('expected Hoppin app');
  });
  it.each([
    '#access_token=alpha&refresh_token=beta',
    '?access_token=alpha&refresh_token=beta',
    '?code=example#access_token=alpha',
    '?code=example&refresh_token=beta',
    '?code=example&provider_token=alpha',
    '#code=example',
    '?code=one&code=two',
    '?code=',
    '?code=%20',
    '',
  ])('rejects implicit, missing or ambiguous responses (%s)', (suffix) => {
    expect(() => parseNativeOAuthRedirect(callback + suffix, callback)).toThrow();
  });
  it('reports provider denial without displaying credential-bearing response data', () => {
    expect(() => parseNativeOAuthRedirect(callback + '?error=access_denied&error_description=private-marker', callback))
      .toThrow('Google sign-in could not be completed.');
    expect(() => parseNativeOAuthRedirect(callback + '#error=access_denied', callback))
      .toThrow('Google sign-in could not be completed.');
  });
  it('preserves the web implicit token-fragment and authorization-code flows', () => {
    const web = 'https://hoppin-psi.vercel.app/auth';
    expect(parseWebOAuthRedirect(web + '#access_token=alpha&refresh_token=beta')).toEqual({kind: 'tokens', accessToken:'alpha', refreshToken:'beta'});
    expect(parseWebOAuthRedirect(web + '?code=example')).toEqual({kind:'code', code:'example'});
    expect(parseWebOAuthRedirect(web)).toEqual({kind:'none'});
  });
});

describe('native PKCE challenge and local verifier selection', () => {
  it('requires the exact return URI, S256 challenge, and a local flow selector', () => {
    expect(() => assertNativePkceHandoff(oauthLink(), callback, 'a'.repeat(32))).not.toThrow();
    expect(() => assertNativePkceHandoff(oauthLink('plain'), callback, 'a'.repeat(32))).toThrow();
    expect(() => assertNativePkceHandoff(oauthLink('s256','hoppin://auth?wildcard=true'), callback, 'a'.repeat(32))).toThrow();
    expect(() => assertNativePkceHandoff(oauthLink('s256',callback,'abc'), callback, 'a'.repeat(32))).toThrow();
    expect(() => assertNativePkceHandoff(oauthLink(), callback, null)).toThrow();
    expect(() => assertNativePkceHandoff(oauthLink(), callback, 'short')).toThrow();
  });
  it('uses PKCE only for the native Supabase client and exchanges using the original local flow id', () => {
    const client = readFileSync('src/lib/supabase.ts','utf8');
    const web = client.indexOf("Platform.OS === 'web'");
    const native = client.indexOf('storage: AsyncStorage', web);
    expect(client.slice(web,native)).not.toContain("flowType: 'pkce'");
    expect(client.slice(native)).toContain("flowType: 'pkce'");
    const auth = readFileSync('src/lib/auth.ts','utf8');
    expect(auth).toContain('assertNativePkceHandoff(data.url, redirectTo, data.flowId)');
    expect(auth).toContain('completeOAuthRedirect(result.url, redirectTo, data.flowId ?? undefined)');
    expect(auth).toContain('exchangeCodeForSession(redirect.code, flowId ? { flowId } : undefined)');
    expect(auth).toContain("!native && redirect.kind === 'tokens'");
  });
  it('adapts the installed native secure random and SHA-256 primitives without plain fallback', async () => {
    type Runtime = Parameters<typeof ensureNativeOAuthCrypto>[0];
    const runtime: Runtime = { TextEncoder };
    const getRandomValues = vi.fn((array: Uint8Array | Uint32Array) => { array.fill(17); });
    const digest = vi.fn((_algorithm: 'SHA-256', output: Uint8Array, data: Uint8Array) => {
      output.set(createHash('sha256').update(data).digest());
    });
    ensureNativeOAuthCrypto(runtime, () => ({ getRandomValues, digest }));
    const array = new Uint32Array(5);
    expect(runtime.crypto!.getRandomValues!(array)).toBe(array);
    expect(getRandomValues).toHaveBeenCalledWith(array);
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'; // RFC 7636 known vector
    const hash = await runtime.crypto!.subtle!.digest!('SHA-256', new TextEncoder().encode(verifier));
    expect(digest).toHaveBeenCalledOnce();
    const bytes = String.fromCharCode(...new Uint8Array(hash));
    const encode = runtime.btoa as (data:string)=>string;
    expect(encode(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
  it('keeps available WebCrypto untouched and fails closed when native primitives are unavailable', () => {
    expect(() => ensureNativeOAuthCrypto({ TextEncoder, btoa, crypto: globalThis.crypto }, () => {
      throw new Error('Should not load native crypto');
    })).not.toThrow();
    expect(() => ensureNativeOAuthCrypto({ TextEncoder, btoa }, () => {
      throw new Error('Native module unavailable');
    })).toThrow('Secure sign-in is unavailable');
  });
});
