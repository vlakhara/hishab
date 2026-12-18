import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { setAuthNotice } from '@/lib/authNotice';
import { RoleContext } from '@/lib/role';
import type { Role } from '@/lib/types';
import { C, Loading } from '@/components/ui';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

// Refresh rates whenever the app comes back to the front.
AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

export default function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // Result of join_shop() for a given user id (null until checked).
  const [checked, setChecked] = useState<{ uid: string; role: Role | null } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email ?? '';
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // First account ever becomes the owner; helpers get in only if the owner added their Gmail.
    supabase.rpc('join_shop').then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        // Offline etc.: keep the saved session as a helper view; screens show their own errors.
        setChecked({ uid: userId, role: 'helper' });
      } else if (data === 'owner' || data === 'helper') {
        setChecked({ uid: userId, role: data });
      } else {
        setChecked({ uid: userId, role: null });
        setAuthNotice(`${email || 'This Gmail'} is not added to the shop yet. Ask the owner to add it in More → Helpers, then try again.`);
        supabase.auth.signOut();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [userId, email]);

  const checking = Boolean(userId) && checked?.uid !== userId;
  if (session === undefined || checking) return <Loading />;
  const role = userId && checked?.uid === userId ? checked.role : null;
  const signedIn = role !== null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <RoleContext.Provider value={{ role: role ?? 'helper', email }}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: C.bg },
              headerTitleStyle: { fontSize: 18, fontWeight: '800', color: C.ink },
              headerTintColor: C.primary,
              headerShadowVisible: false,
              contentStyle: { backgroundColor: C.bg },
              animation: 'slide_from_right',
              animationDuration: 220,
            }}
          >
            <Stack.Protected guard={signedIn}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="item/[id]" options={{ title: 'Item' }} />
              <Stack.Screen name="item/edit" options={{ title: 'Item', presentation: 'modal', animation: 'slide_from_bottom' }} />
            </Stack.Protected>
            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="setup" options={{ title: 'Dukaan' }} />
            </Stack.Protected>
          </Stack>
        </RoleContext.Provider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
