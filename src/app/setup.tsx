import { useState } from 'react';
import { Text } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { BigButton, Body, C, Card, ErrorBox, H, Screen } from '@/components/ui';
import { friendlyError, isConfigured, supabase } from '@/lib/supabase';
import { takeAuthNotice } from '@/lib/authNotice';

WebBrowser.maybeCompleteAuthSession();

/**
 * Shown only once. Tap "Continue with Google", pick the Google account already on the phone.
 * The first account ever to do this becomes the shop's owner; after that the app opens
 * straight to the hisaab and never asks again.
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
      <H>Welcome 🙏</H>
      <Card>
        <Body>Tap the button and choose the Google account on this phone.</Body>
        <Body color={C.sub}>This is needed only once. After this the app opens straight to the hisaab.</Body>
      </Card>
      {error ? <ErrorBox message={error} /> : null}
      <BigButton title="Continue with Google" onPress={continueWithGoogle} loading={busy} />
      <Text style={{ color: C.sub, fontSize: 14 }}>
        Only the first Google account linked here can see the shop&apos;s hisaab.
      </Text>
    </Screen>
  );
}
