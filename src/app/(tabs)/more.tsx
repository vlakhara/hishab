import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { BigButton, Body, C, Card, ErrorBox, Field, Label, Loading, Screen, T } from '@/components/ui';
import { useAddHelper, useMembers, useRemoveHelper, useTransferOwner } from '@/lib/api';
import { useRole } from '@/lib/role';
import { friendlyError, supabase } from '@/lib/supabase';
import type { Member } from '@/lib/types';

export default function More() {
  const { role, email } = useRole();
  return (
    <Screen>
      <Card>
        <Label>Signed in as</Label>
        <Body bold>{email}</Body>
        <Text style={{ fontSize: T.small, color: role === 'owner' ? C.green : C.sub, fontWeight: '700' }}>
          {role === 'owner' ? 'Owner: can change rates and add helpers' : 'Helper'}
        </Text>
      </Card>
      {role === 'owner' ? <Helpers /> : null}
      <BigButton
        title="Sign out"
        kind="plain"
        onPress={() =>
          Alert.alert('Sign out?', 'You will need Google sign-in again to open the app.', [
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
  const [gmail, setGmail] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function addHelper() {
    const e = gmail.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return setError('Please enter the helper’s Gmail address.');
    setError(null);
    add.mutate(
      { email: e, name },
      {
        onSuccess: () => {
          setGmail('');
          setName('');
        },
        onError: (err) => setError(friendlyError(err)),
      },
    );
  }

  function askRemove(m: Member) {
    Alert.alert(`Remove ${m.name ?? m.email}?`, 'They lose access to the app at once. Bills they made stay.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(m.id, { onError: (e) => setError(friendlyError(e)) }) },
    ]);
  }

  function askTransfer(m: Member) {
    Alert.alert(
      `Make ${m.name ?? m.email} the owner?`,
      'They will see buying rates and manage helpers. You become a helper.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Make owner',
          style: 'destructive',
          onPress: () =>
            transfer.mutate(m.id, {
              onSuccess: () => supabase.auth.refreshSession().then(() => supabase.auth.signOut()),
              onError: (e) => setError(friendlyError(e)),
            }),
        },
      ],
    );
  }

  const helpers = (members.data ?? []).filter((m) => m.role === 'helper');
  return (
    <>
      <Text style={{ fontSize: T.big, fontWeight: '800', color: C.ink, marginTop: 6 }}>Helpers</Text>
      {members.isLoading ? <Loading /> : null}
      {members.error ? <ErrorBox message={friendlyError(members.error)} /> : null}
      {helpers.length === 0 && !members.isLoading ? <Body color={C.sub}>No helpers yet.</Body> : null}
      {helpers.map((m) => (
        <Card key={m.id}>
          <Body bold>{m.name ?? m.email}</Body>
          {m.name ? <Text style={{ fontSize: T.small, color: C.sub }}>{m.email}</Text> : null}
          <Text style={{ fontSize: T.small, color: m.user_id ? C.green : C.amber, fontWeight: '700' }}>
            {m.user_id ? '✓ Signed in' : 'Not signed in yet'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
            <View style={{ flex: 1 }}>
              <BigButton title="Remove" kind="plain" onPress={() => askRemove(m)} />
            </View>
            {m.user_id ? (
              <View style={{ flex: 1 }}>
                <BigButton title="Make owner" kind="plain" onPress={() => askTransfer(m)} />
              </View>
            ) : null}
          </View>
        </Card>
      ))}
      <Card>
        <Body bold>Add a helper</Body>
        <Field label="Helper’s Gmail" value={gmail} onChangeText={setGmail} autoCapitalize="none" keyboardType="email-address" placeholder="name@gmail.com" />
        <Field label="Name (optional)" value={name} onChangeText={setName} placeholder="e.g. Ravi" />
        {error ? <ErrorBox message={error} /> : null}
        <BigButton title="Add helper" onPress={addHelper} loading={add.isPending} />
        <Text style={{ fontSize: T.small, color: C.sub }}>
          The helper then installs Dukaan and taps Continue with Google with this Gmail. Helpers see selling rates and stock, never buying rates.
        </Text>
      </Card>
    </>
  );
}
