import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { setAuthNotice } from '@/lib/authNotice';
import { C, Loading } from '@/components/ui';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

// Refresh the numbers whenever Papa comes back to the app (e.g. the next morning).
AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

export default function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // Result of the ownership check for a given user id (null until checked).
  const [checked, setChecked] = useState<{ uid: string; ok: boolean } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // First account ever becomes the owner; returns true for the owner, false for anyone else.
    supabase.rpc('claim_shop').then(({ data, error }) => {
      if (cancelled) return;
      if (error || data) {
        // owner — or offline etc.: keep the saved session; screens show their own errors
        setChecked({ uid: userId, ok: true });
      } else {
        setChecked({ uid: userId, ok: false });
        setAuthNotice('This shop is already linked to another Google account. Please pick that account.');
        supabase.auth.signOut();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const checking = Boolean(userId) && checked?.uid !== userId;
  if (session === undefined || checking) return <Loading />;
  const signedIn = Boolean(userId) && checked?.uid === userId && checked?.ok === true;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.bg },
            headerTitleStyle: { fontSize: 22, fontWeight: '700' },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: C.bg },
            animation: 'slide_from_right',
            animationDuration: 220,
          }}
        >
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="employee/new" options={{ title: 'Add Helper' }} />
            <Stack.Screen name="employee/[id]" options={{ title: 'Helper' }} />
            <Stack.Screen name="employee/edit/[id]" options={{ title: 'Edit details' }} />
            <Stack.Screen name="employee/salary/[id]" options={{ title: 'Change Salary' }} />
            <Stack.Screen name="settings" options={{ title: 'Settings' }} />
            <Stack.Screen name="leave/new" options={{ title: 'Add Leave' }} />
            <Stack.Screen name="upad/new" options={{ title: 'Add Advance' }} />
            <Stack.Screen name="hisaab/[employeeId]" options={{ title: 'Salary' }} />
            <Stack.Screen name="year" options={{ title: 'Year summary' }} />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="setup" options={{ title: 'One-time setup' }} />
          </Stack.Protected>
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
