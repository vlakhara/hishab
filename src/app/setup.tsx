import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { BigButton, C, ErrorBox, H, Screen, T } from '@/components/ui';
import { friendlyError, isConfigured, supabase } from '@/lib/supabase';
import { takeAuthNotice } from '@/lib/authNotice';

WebBrowser.maybeCompleteAuthSession();

/**
 * Shown only once per phone. The first Google account ever becomes the owner;
 * helpers get in only after the owner adds their Gmail.
 */
export default function Setup() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => takeAuthNotice());

  if (!isConfigured) {
    return (
      <Screen>
        <H>App not configured</H>
        <ErrorBox message="EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are missing. Add them to .env and rebuild." />
      </Screen>
    );
  }

  async function continueWithGoogle() {
    setBusy(true);
    setError(null);
    try {
      const redirectTo = Linking.createURL('auth');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
      });
      if (error || !data.url) throw error ?? new Error('Could not start Google sign-in.');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') {
        setBusy(false);
        return; // closed by the user — just stay on this screen
      }
      const { queryParams } = Linking.parse(result.url);
      const code = typeof queryParams?.code === 'string' ? queryParams.code : null;
      if (!code) {
        const desc = queryParams?.error_description;
        throw new Error(typeof desc === 'string' ? desc : 'Google sign-in did not finish.');
      }
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw exchangeError;
      // The layout now checks ownership and opens Home (or comes back here with a message).
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 10, marginTop: 40, marginBottom: 16 }}>
        <Image source={require('../../assets/icon.png')} style={{ width: 96, height: 96, borderRadius: 24 }} />
        <Text style={{ fontSize: 30, fontWeight: '800', color: C.ink, letterSpacing: -0.5 }}>Dukaan</Text>
        <Text style={{ fontSize: T.body, color: C.sub, textAlign: 'center', lineHeight: 22 }}>
          Rates, stock and bills for the shop,{'\n'}in your pocket.
        </Text>
      </View>
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Continue with Google" icon="logo-google" onPress={continueWithGoogle} loading={busy} />
      <Text style={{ color: C.sub, fontSize: T.small, textAlign: 'center', lineHeight: 20 }}>
        Only once on this phone.{'\n'}Helpers: ask the owner to add your Gmail first.
      </Text>
    </Screen>
  );
}
