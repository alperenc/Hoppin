// Pure OAuth response parsing; keep credential-bearing URLs out of logs.
export type OAuthRedirect =
  | { kind: 'code'; code: string }
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'none' };

function getOAuthParams(parsed: URL): URLSearchParams {
  const params = new URLSearchParams(parsed.search);
  const hash = parsed.hash.startsWith('#') ? parsed.hash.slice(1) : parsed.hash;
  if (hash) {
    const hashParams = new URLSearchParams(hash.includes('?') ? hash.split('?').pop() : hash);
    hashParams.forEach((value, key) => {
      if (!params.has(key)) params.set(key, value);
    });
  }
  return params;
}

const callbackBase = (url: string) => url.split(/[?#]/, 1)[0];

/**
 * The OS may match only the registered scheme. Check the exact callback before
 * consuming an authorization code. Never accept implicit bearer tokens on
 * native clients, even if an unexpected app link uses our scheme.
 */
export function parseNativeOAuthRedirect(url: string, expectedRedirect: string): { kind: 'code'; code: string } {
  let parsed: URL;
  try {
    parsed = new URL(url);
    const expected = new URL(expectedRedirect);
    if (
      callbackBase(url) !== expectedRedirect ||
      parsed.protocol !== expected.protocol ||
      parsed.host !== expected.host ||
      parsed.pathname !== expected.pathname ||
      parsed.username || parsed.password || expected.search || expected.hash
    ) throw new Error();
  } catch {
    throw new Error('Google did not return to the expected Hoppin app.');
  }

  const params = getOAuthParams(parsed);
  if (params.has('error') || params.has('error_description') || params.has('error_code')) {
    throw new Error('Google sign-in could not be completed.');
  }
  if (['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token'].some((key) => params.has(key))) {
    throw new Error('Google returned an unexpected sign-in response.');
  }

  // Supabase PKCE returns one authorization code in the query, not the fragment.
  const codes = new URLSearchParams(parsed.search).getAll('code');
  if (parsed.hash || codes.length !== 1 || !codes[0].trim() || codes[0] !== codes[0].trim()) {
    throw new Error('Google did not return a valid authorization code.');
  }
  return { kind: 'code', code: codes[0] };
}

/** Existing web pop-up flow supports both code and token-fragment responses. */
export function parseWebOAuthRedirect(url: string): OAuthRedirect {
  const params = getOAuthParams(new URL(url));
  const error = params.get('error_description') ?? params.get('error') ?? params.get('error_code');
  if (error) throw new Error(error);

  const code = params.get('code');
  if (code) return { kind: 'code', code };

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'tokens', accessToken, refreshToken };
  return { kind: 'none' };
}

/** Check the actual SDK handoff; auth-js can otherwise silently choose plain. */
export function assertNativePkceHandoff(url: string, expectedRedirect: string, flowId?: string | null): asserts flowId is string {
  let query: URLSearchParams;
  try {
    query = new URL(url).searchParams;
  } catch {
    throw new Error('Secure Google sign-in could not start. Please try again.');
  }
  if (
    query.get('redirect_to') !== expectedRedirect ||
    query.get('code_challenge_method') !== 's256' ||
    !/^[A-Za-z0-9_-]{43}$/.test(query.get('code_challenge') ?? '') ||
    !flowId || !/^[A-Za-z0-9_-]{8,64}$/.test(flowId)
  ) {
    throw new Error('Secure Google sign-in could not start. Please try again.');
  }
}
