import { ColorValue, Text } from 'react-native';
import { Tabs } from 'expo-router';
import { C } from '@/components/ui';

function icon(glyph: string) {
  return function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Text style={{ fontSize: 20, color, opacity: focused ? 1 : 0.6 }}>{glyph}</Text>;
  };
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: C.bg },
        headerTitleStyle: { fontSize: 20, fontWeight: '700' },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: C.bg },
        tabBarActiveTintColor: C.primary,
        tabBarLabelStyle: { fontSize: 13, fontWeight: '700' },
        tabBarStyle: { height: 64, paddingTop: 6, borderTopColor: C.line },
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Rate list', tabBarLabel: 'Items', tabBarIcon: icon('📦') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('⚙️') }} />
    </Tabs>
  );
}
