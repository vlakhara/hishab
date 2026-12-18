import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Avatar, BigButton, C, Card, Divider, ErrorBox, Field, Icon, Loading, Pill, Screen, Section, T, tap } from '@/components/ui';
import { useAddHelper, useMembers, useRemoveHelper, useTransferOwner } from '@/lib/api';
import { useRole } from '@/lib/role';
import { friendlyError, supabase } from '@/lib/supabase';
import type { Member } from '@/lib/types';

export default function More() {
  const { role, email } = useRole();
  return (
    <Screen inTab>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar text={email} size={52} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: T.body, fontWeight: '700', color: C.ink }} numberOfLines={1}>
            {email}
          </Text>
          {role === 'owner' ? (
            <Pill text="Owner" icon="shield-checkmark" color={C.green} bg={C.greenSoft} />
          ) : (
            <Pill text="Helper" icon="person" />
          )}
        </View>
      </Card>
      {role === 'owner' ? <Helpers /> : (
        <Text style={{ fontSize: T.small, color: C.sub, paddingHorizontal: 4 }}>
          You can see items and selling prices. Only the owner can change rates.
        </Text>
      )}
      <BigButton
        title="Sign out"
        kind="ghost"
        icon="log-out-outline"
        onPress={() =>
          Alert.alert('Sign out?', 'You will need to sign in with Google again.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => supabase.auth.signOut() },
          ])
        }
      />
    </Screen>
  );
}

function Helpers() {
  const members = useMembers();
  const add = useAddHelper();
  const remove = useRemoveHelper();
  const transfer = useTransferOwner();
  const [adding, setAdding] = useState(false);
  const [gmail, setGmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function addHelper() {
    const e = gmail.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return setError('That doesn’t look like a Gmail address.');
    setError(null);
    add.mutate(
      { email: e, name },
      {
        onSuccess: () => {
          tap('success');
          setGmail('');
          setName('');
          setAdding(false);
        },
        onError: (err) => setError(friendlyError(err)),
      },
    );
  }

  function manage(m: Member) {
    const who = m.name ?? m.email;
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [
      {
        text: 'Remove helper',
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Remove ${who}?`, 'They lose access straight away. Bills they made stay.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(m.id, { onError: (e) => setError(friendlyError(e)) }) },
          ]),
      },
    ];
    if (m.user_id)
      buttons.push({
        text: 'Make owner',
        onPress: () =>
          Alert.alert(`Make ${who} the owner?`, 'They will see buying prices and manage helpers. You become a helper.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Make owner',
              style: 'destructive',
              onPress: () => transfer.mutate(m.id, { onSuccess: () => supabase.auth.signOut(), onError: (e) => setError(friendlyError(e)) }),
            },
          ]),
      });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(who, m.email, buttons);
  }

  const helpers = (members.data ?? []).filter((m) => m.role === 'helper');
  return (
    <Section
      title="Helpers"
      right={
        !adding ? (
          <Pressable onPress={() => { tap(); setAdding(true); }} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="person-add-outline" size={17} color={C.primary} />
            <Text style={{ fontSize: T.small, color: C.primary, fontWeight: '700' }}>Add</Text>
          </Pressable>
        ) : undefined
      }
    >
      {members.isLoading ? <Loading /> : null}
      {members.error ? <ErrorBox message={friendlyError(members.error)} /> : null}

      {helpers.length > 0 ? (
        <Card style={{ gap: 0, paddingVertical: 6 }}>
          {helpers.map((m, n) => (
            <View key={m.id}>
              {n > 0 ? <Divider /> : null}
              <Pressable
                onPress={() => { tap(); manage(m); }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}
              >
                <Avatar text={m.name ?? m.email} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: T.body, fontWeight: '700', color: C.ink }} numberOfLines={1}>{m.name ?? m.email}</Text>
                  <Text style={{ fontSize: T.tiny, color: m.user_id ? C.green : C.amber, fontWeight: '600' }}>
                    {m.user_id ? 'Using the app' : 'Waiting for first sign-in'}
                  </Text>
                </View>
                <Icon name="ellipsis-horizontal" color={C.faint} />
              </Pressable>
            </View>
          ))}
        </Card>
      ) : !members.isLoading && !adding ? (
        <Card onPress={() => setAdding(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="people-outline" size={26} color={C.primary} />
          <Text style={{ fontSize: T.body, color: C.ink, flex: 1 }}>No helpers yet. Tap to add one by their Gmail.</Text>
        </Card>
      ) : null}

      {adding ? (
        <Card style={{ gap: 12 }}>
          <Field label="Helper’s Gmail" value={gmail} onChangeText={setGmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="name@gmail.com" autoFocus />
          <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Ravi (optional)" />
          {error ? <ErrorBox message={error} /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <BigButton title="Cancel" kind="ghost" onPress={() => { setAdding(false); setError(null); }} />
            </View>
            <View style={{ flex: 2 }}>
              <BigButton title="Add helper" icon="checkmark" onPress={addHelper} loading={add.isPending} />
            </View>
          </View>
          <Text style={{ fontSize: T.tiny, color: C.sub, lineHeight: 17 }}>
            They install Dukaan and tap “Continue with Google” with this Gmail. Helpers see selling prices, never buying prices.
          </Text>
        </Card>
      ) : null}
      {!adding && error ? <ErrorBox message={error} /> : null}
    </Section>
  );
}
