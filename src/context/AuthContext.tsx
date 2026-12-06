import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Session, User, AuthError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabase';

// getSession() only reads the locally cached JWT — it stays "valid" (and the
// app stays "logged in") even after the account behind it is deleted server
// side, until the access token happens to expire and a refresh is attempted.
// getUser() instead pings the server, so it's what actually notices a
// deleted/invalid account. A genuine network failure (no connectivity) must
// not be treated the same way, or the user gets signed out just for being
// offline — distinguish by status: a definite 4xx means the server rejected
// the account itself, while no status (or 5xx) means the request didn't
// really complete and should be left alone.
async function userStillExists(): Promise<boolean> {
  const { error } = await supabase.auth.getUser();
  if (!error) return true;
  const status = (error as { status?: number }).status;
  if (status !== undefined && status >= 400 && status < 500) return false;
  return true;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: AuthError | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: AuthError | null }>;
  signInWithApple: () => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | null }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Load session on mount
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);

      if (session && !(await userStillExists())) {
        await supabase.auth.signOut();
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // getSession() only reads the cached JWT, so an account deleted while the
    // app was backgrounded wouldn't be noticed until the token's next
    // scheduled refresh. Re-validate against the server every time the app
    // comes back to the foreground instead of waiting for that.
    const appStateSub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      const { data: { session } } = await supabase.auth.getSession();
      if (session && !(await userStillExists())) {
        await supabase.auth.signOut();
      }
    });

    return () => {
      subscription.unsubscribe();
      appStateSub.remove();
    };
  }, []);

  // Links invitations addressed to this account's email that were created
  // before the account existed.  Kept out of onAuthStateChange: calling
  // supabase from inside that callback can deadlock.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    supabase.rpc('claim_pending_invitations');
  }, [userId]);

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error };
    } catch (e) {
      // signInWithPassword resolves to {data, error} by contract; guard against a
      // thrown exception anyway so it can't crash the screen it's called from.
      console.error('[Auth] signIn threw ->', e instanceof Error ? e.message : e);
      return { error: { message: e instanceof Error ? e.message : 'Unknown error during sign in' } as AuthError };
    }
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
        },
      });
      // If session is returned, email confirmation is disabled → auto-signed in
      const needsConfirmation = !error && !data.session;
      return { error, needsConfirmation };
    } catch (e) {
      console.error('[Auth] signUp threw ->', e instanceof Error ? e.message : e);
      return {
        error: { message: e instanceof Error ? e.message : 'Unknown error during sign up' } as AuthError,
        needsConfirmation: false,
      };
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'flowx://reset-password',
    });
    return { error };
  };

  const signInWithOAuth = async (provider: 'apple' | 'google') => {
    try {
      // Redirect into a dedicated screen inside the (auth) group, not the bare
      // "/" root: Android delivers this deep link to Expo Router's own linking
      // handler in parallel with WebBrowser capturing it, and a route outside
      // (auth) would trip AuthGate's "no user -> welcome" redirect for a frame
      // before the session resolves, flashing the welcome screen.
      const redirectTo = Linking.createURL('/oauth-callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error) return { error };
      if (!data.url) return { error: null };

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

      if (result.type === 'success') {
        // result.url is the full redirect (e.g. "flowx:///?code=..."); GoTrueClient's
        // exchangeCodeForSession expects just the auth code itself, not a URL — passing
        // the whole URL silently fails server-side with "invalid flow state, no valid
        // flow state found" since the server has no flow matching that literal string.
        const match = result.url.match(/[?&]code=([^&]+)/);
        const authCode = match ? decodeURIComponent(match[1]) : null;
        if (!authCode) {
          return { error: { message: 'No authorization code found in redirect URL' } as AuthError };
        }

        const { error: sessionError } = await supabase.auth.exchangeCodeForSession(authCode);
        if (sessionError) return { error: sessionError };
      }

      return { error: null };
    } catch (e) {
      console.error('[Auth] signInWithOAuth threw ->', e instanceof Error ? e.message : e);
      return { error: { message: e instanceof Error ? e.message : 'Unknown error during OAuth sign in' } as AuthError };
    }
  };

  const signInWithApple = () => signInWithOAuth('apple');
  const signInWithGoogle = () => signInWithOAuth('google');

  return (
    <AuthContext.Provider value={{ user, session, loading, signIn, signUp, signOut, resetPassword, signInWithApple, signInWithGoogle }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
