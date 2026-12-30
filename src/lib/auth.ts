import { makeRedirectUri } from 'expo-auth-session';
import { requireNativeModule } from 'expo';
import { parseNativeOAuthRedirect, parseWebOAuthRedirect, assertNativePkceHandoff } from '@/src/lib/oauthRedirect';
import { ensureNativeOAuthCrypto, type NativePkceCrypto } from '@/src/lib/nativeOAuthCrypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { AuthChangeEvent, AuthResponse, Session, User } from '@supabase/supabase-js';
import { clearSupabaseAuthStorage, isSupabaseConfigured, supabase } from '@/src/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export type AuthState = {
  session: Session | null;
  user: User | null;
};

export type SocialAuthProvider = 'google';

export const isAuthAvailable = isSupabaseConfigured;

const oauthRedirectTo = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.origin) {
    return `${window.location.origin}/auth`;
  }

  return makeRedirectUri({
    scheme: 'hoppin',
    path: 'auth',
  });
};

function prepareNativeOAuthCrypto() {
  if (Platform.OS !== 'web') {
    ensureNativeOAuthCrypto(globalThis, () => requireNativeModule<NativePkceCrypto>('ExpoCrypto'));
  }
}

export async function completeOAuthRedirect(url: string, expectedRedirect = oauthRedirectTo(), flowId?: string): Promise<AuthState> {
  if (!isSupabaseConfigured) {
    return { session: null, user: null };
  }

  const native = Platform.OS !== 'web';
  const redirect = native
    ? parseNativeOAuthRedirect(url, expectedRedirect)
    : parseWebOAuthRedirect(url);

  if (redirect.kind === 'code') {
    // Use the original local PKCE flow selector, not an untrusted URL parameter.
    if (native && !flowId) throw new Error('Google sign-in has expired. Please try again.');
    const response = await supabase.auth.exchangeCodeForSession(redirect.code, flowId ? { flowId } : undefined);
    if (response.error) {
      throw response.error;
    }
    return {
      session: response.data.session,
      user: response.data.user,
    };
  }

  if (!native && redirect.kind === 'tokens') {
    const response = await supabase.auth.setSession({
      access_token: redirect.accessToken,
      refresh_token: redirect.refreshToken,
    });
    if (response.error) {
      throw response.error;
    }
    return {
      session: response.data.session,
      user: response.data.user,
    };
  }

  return getAuthState();
}

export async function getAuthState(): Promise<AuthState> {
  if (!isSupabaseConfigured) {
    return { session: null, user: null };
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    return { session: null, user: null };
  }

  return {
    session: data.session,
    user: data.session?.user ?? null,
  };
}

export async function hasAuthenticatedSession(): Promise<boolean> {
  const { session } = await getAuthState();
  return Boolean(session);
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResponse> {
  if (!isSupabaseConfigured) {
    throw new Error('Auth is unavailable until Supabase is configured.');
  }

  const response = await supabase.auth.signInWithPassword({ email, password });
  if (response.error) {
    throw response.error;
  }
  return response;
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthResponse> {
  if (!isSupabaseConfigured) {
    throw new Error('Auth is unavailable until Supabase is configured.');
  }

  // Native sign-up also uses PKCE when email confirmation is enabled.
  prepareNativeOAuthCrypto();
  const response = await supabase.auth.signUp({ email, password });
  if (response.error) {
    throw response.error;
  }
  return response;
}

export async function signInWithOAuthProvider(provider: SocialAuthProvider): Promise<AuthState> {
  if (!isSupabaseConfigured) {
    throw new Error('Auth is unavailable until Supabase is configured.');
  }

  const redirectTo = oauthRedirectTo();
  const native = Platform.OS !== 'web';
  if (native) prepareNativeOAuthCrypto();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo,
      skipBrowserRedirect: true,
    },
  });

  if (error) {
    throw error;
  }

  if (!data.url) {
    throw new Error('Could not start Google sign-in.');
  }

  // Fail closed rather than opening a handoff with a plain/missing challenge.
  if (native) assertNativePkceHandoff(data.url, redirectTo, data.flowId);
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success' || !result.url) {
    return { session: null, user: null };
  }

  return completeOAuthRedirect(result.url, redirectTo, data.flowId ?? undefined);
}

export async function signOut(): Promise<void> {
  if (!isSupabaseConfigured) return;

  try {
    await supabase.auth.signOut({ scope: 'local' });
  } finally {
    await clearSupabaseAuthStorage();
  }

  const { session } = await getAuthState();
  if (session) {
    throw new Error('Could not clear the local auth session.');
  }
}

export async function getAuthUserEmail(): Promise<string | undefined> {
  const { user } = await getAuthState();
  return user?.email ?? undefined;
}

export function onAuthStateChange(
  callback: (event: AuthChangeEvent, state: AuthState) => void
): { unsubscribe: () => void } {
  if (!isSupabaseConfigured) {
    return { unsubscribe: () => {} };
  }

  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(event, {
      session,
      user: session?.user ?? null,
    });
  });

  return {
    unsubscribe: () => data.subscription.unsubscribe(),
  };
}
