import { ColorValue, Text } from 'react-native';
import { Tabs } from 'expo-router';
import { C } from '@/components/ui';

function icon(glyph: string) {
  return function TabIcon({ color }: { color: ColorValue }) {
    return <Text style={{ fontSize: 20, color }}>{glyph}</Text>;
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
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('🏠') }} />
      <Tabs.Screen name="staff" options={{ title: 'Helpers', tabBarIcon: icon('👥') }} />
      <Tabs.Screen name="hisaab" options={{ title: 'Salary', tabBarIcon: icon('📒') }} />
    </Tabs>
  );
}
