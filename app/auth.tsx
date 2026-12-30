import { useThemedStyles, type HoppinTheme } from '@/src/components/hoppinTheme';
import { useAdaptiveScreen } from '@/src/components/useAdaptiveScreen';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View, Keyboard, Platform, ScrollView } from 'react-native';
import { AppTouchable as TouchableOpacity } from '@/src/components/AppTouchable';
import { useTaskDismiss } from '@/src/components/useTaskDismiss';
import { GoogleSignInButton } from '@/src/components/GoogleSignInButton';
import { TaskCloseButton } from '@/src/components/TaskCloseButton';
import { isAuthAvailable, getAuthState, signInWithEmail, signInWithOAuthProvider, signUpWithEmail } from '@/src/lib/auth';

const allowedPostAuthRoutes = new Set(['/checkin', '/home', '/discover', '/profile', '/passport']);

const normalizeReturnTo = (value: string | string[] | undefined) => {
  const destination = Array.isArray(value) ? value[0] : value;
  if (destination && (destination === '/trail/new' || /^\/trail\/[^/]+$/.test(destination))) {
    return destination;
  }
  return destination && allowedPostAuthRoutes.has(destination) ? destination : '/';
};

export default function AuthRoute() {
  const { theme, styles } = useThemedStyles(makeStyles);
  const adaptive = useAdaptiveScreen('standalone', 480);
  const router = useRouter();
  const params = useLocalSearchParams<{ returnTo?: string | string[]; mode?: string }>();
  const postAuthDestination = normalizeReturnTo(params.returnTo);
  const [mode, setMode] = useState<'signIn' | 'signUp'>(params.mode === 'signUp' ? 'signUp' : 'signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const busy = isSubmitting || isGoogleSubmitting;
  const task = useTaskDismiss('/', false, busy, 'Discard sign-in?');

  useEffect(() => {
    let mounted = true;

    const resolve = async () => {
      try {
        const auth = isAuthAvailable ? await getAuthState() : { user: null };
        if (!mounted) return;
        if (auth.user) {
          router.replace(postAuthDestination);
          return;
        }
      } catch {
        if (!mounted) return;
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    resolve();

    return () => {
      mounted = false;
    };
  }, [postAuthDestination, router]);

  const submit = async () => {
    if (busy || !isAuthAvailable) return;
    Keyboard.dismiss();
    setStatus('');
    setIsSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !password.trim()) {
        setStatus('Email and password are required.');
        setIsSubmitting(false);
        return;
      }

      if (mode === 'signIn') {
        const result = await signInWithEmail(normalizedEmail, password);
        if (result.data.session) {
          task.complete(() => router.replace(postAuthDestination));
          return;
        }
        setStatus('Sign in failed. Check your credentials.');
      } else {
        const result = await signUpWithEmail(normalizedEmail, password);
        if (result.data.session) {
          task.complete(() => router.replace(postAuthDestination));
          return;
        }
        setStatus('Account created. Check your email to confirm your signup.');
        setMode('signIn');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Authentication failed.';
      setStatus(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const continueWithGoogle = async () => {
    if (busy || !isAuthAvailable) return;
    Keyboard.dismiss();
    setStatus('');
    setIsGoogleSubmitting(true);
    try {
      const auth = await signInWithOAuthProvider('google');
      if (auth.session) {
        task.complete(() => router.replace(postAuthDestination));
        return;
      }
      setStatus('Google sign-in was cancelled.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Google sign-in failed.';
      setStatus(message);
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={theme.link} />
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.container, adaptive.contentStyle]} onLayout={adaptive.onLayout} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
        <TaskCloseButton label="Close auth screen" onPress={task.close} disabled={busy} style={styles.closeButton} />
        <Text accessibilityRole="header" style={styles.title}>{mode === 'signIn' ? 'Welcome back' : 'Create account'}</Text>
        <Text style={styles.subtitle}>
          {isAuthAvailable ? (mode === 'signUp' ? 'Create your Hoppin passport and start collecting experiences.' : 'Sign in to sync your passport across devices.') : 'This local build is running with seeded demo data.'}
        </Text>

        {!isAuthAvailable ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Demo profile active</Text>
            <Text style={styles.noticeText}>
              Explore the sample passport without an account. Signing in is unavailable in this preview.
            </Text>
          </View>
        ) : null}

        <GoogleSignInButton onPress={continueWithGoogle} disabled={!isAuthAvailable || isSubmitting} busy={isGoogleSubmitting} />

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or use email</Text>
          <View style={styles.dividerLine} />
        </View>

        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordInput.current?.focus()}
          accessibilityLabel="Email"
          keyboardType="email-address"
          placeholder="Email"
          placeholderTextColor={theme.placeholder}
          editable={isAuthAvailable && !busy}
          style={[styles.input, !isAuthAvailable ? styles.inputDisabled : undefined]}
          value={email}
          onChangeText={setEmail}
        />
        <TextInput keyboardAppearance={theme.isDark ? "dark" : "light"}
          ref={passwordInput}
          autoCapitalize="none"
          placeholder="Password"
          placeholderTextColor={theme.placeholder}
          secureTextEntry
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
          accessibilityLabel="Password"
          returnKeyType="go"
          onSubmitEditing={submit}
          editable={isAuthAvailable && !busy}
          style={[styles.input, !isAuthAvailable ? styles.inputDisabled : undefined]}
          value={password}
          onChangeText={setPassword}
        />

        {!!status ? <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text> : null}

        <TouchableOpacity style={[styles.primary, !isAuthAvailable || busy || !email.trim() || !password ? styles.disabled : undefined]} onPress={submit} disabled={!isAuthAvailable || busy || !email.trim() || !password}>
          <Text style={styles.primaryText}>
            {isSubmitting ? 'Working...' : mode === 'signIn' ? 'Sign in' : 'Sign up'}
          </Text>
        </TouchableOpacity>

        {!isAuthAvailable ? (
          <TouchableOpacity style={styles.demoButton} onPress={task.close}>
            <Text style={styles.demoButtonText}>Continue with demo profile</Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          style={styles.secondary}
          disabled={busy}
          onPress={() => {
            setStatus('');
            setMode((current) => (current === 'signIn' ? 'signUp' : 'signIn'));
          }}
        >
          <Text style={styles.secondaryText}>
            {mode === 'signIn' ? 'Need an account? Sign up' : 'Already have one? Sign in'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const makeStyles = (theme: HoppinTheme) => StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: theme.background,
  },
  container: {
    flexGrow: 1,
    justifyContent: Platform.OS === 'web' ? 'center' : 'flex-start',
    padding: 16,
  },
  centered: {
    alignItems: 'center',
    backgroundColor: theme.background,
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    color: theme.text,
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtitle: {
    color: theme.secondaryText,
    marginBottom: 24,
  },
  closeButton: { alignSelf: Platform.OS === 'android' ? 'flex-start' : 'flex-end', marginBottom: 24 },
  notice: {
    backgroundColor: theme.surfaceRaised,
    borderColor: theme.border,
    borderRadius: theme.radius,
    borderWidth: 1,
    marginBottom: 16,
    padding: 12,
  },
  noticeTitle: {
    color: theme.text,
    fontWeight: '800',
    marginBottom: 6,
  },
  noticeText: {
    color: theme.secondaryText,
    lineHeight: 20,
  },
  dividerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  dividerLine: {
    backgroundColor: theme.border,
    flex: 1,
    height: 1,
  },
  dividerText: {
    color: theme.secondaryText,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  input: {
    fontSize: 16,
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  inputDisabled: {
    opacity: 0.5,
  },
  status: {
    color: theme.text,
    marginBottom: 12,
    padding: 10,
    backgroundColor: theme.surfaceRaised,
    borderRadius: theme.radius,
    textAlign: 'center',
  },
  primary: {
    backgroundColor: theme.accentContainer,
    borderRadius: theme.radius,
    padding: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: {
    color: theme.onAccent,
    fontWeight: '700',
  },
  demoButton: {
    marginTop: 12,
    backgroundColor: theme.primary,
    borderRadius: theme.radius,
    padding: 12,
    alignItems: 'center',
  },
  demoButtonText: {
    color: theme.onPrimary,
    fontWeight: '800',
  },
  secondary: {
    marginTop: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryText: {
    color: theme.link,
  },
  disabled: {
    opacity: 0.55,
  },
});
