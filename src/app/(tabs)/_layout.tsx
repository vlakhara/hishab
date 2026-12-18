import { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, Icon, IconName, tap } from '@/components/ui';

function icon(on: IconName, off: IconName) {
  return function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon name={focused ? on : off} size={23} color={String(color)} />;
  };
}

export default function TabLayout() {
  // Leave room for the phone's own navigation buttons / gesture bar below the tabs.
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenListeners={{ tabPress: () => tap() }}
      screenOptions={{
        headerStyle: { backgroundColor: C.bg },
        headerTitleStyle: { fontSize: 20, fontWeight: '800', color: C.ink },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: C.bg },
        tabBarActiveTintColor: C.primary,
        tabBarInactiveTintColor: C.faint,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
        tabBarStyle: {
          height: 62 + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom + 6,
          backgroundColor: C.card,
          borderTopWidth: 0,
          elevation: 12,
          shadowColor: '#000',
          shadowOpacity: 0.06,
          shadowRadius: 10,
        },
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" options={{ headerShown: false, tabBarLabel: 'Items', tabBarIcon: icon('pricetags', 'pricetags-outline') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}
