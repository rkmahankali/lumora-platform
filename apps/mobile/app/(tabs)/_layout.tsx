import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useTheme } from '@/lib/ui';

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: t.text,
        tabBarInactiveTintColor: t.faint,
        tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.line },
        headerStyle: { backgroundColor: t.bg },
        headerTitleStyle: { fontWeight: '700', color: t.text },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          headerTitle: 'Lumora',
          headerTitleStyle: { fontWeight: '800', fontSize: 22, color: t.text },
          headerTitleAlign: 'left',
          tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color as string} size={size} />,
        }}
      />
      <Tabs.Screen name="studio" options={{ title: 'Studio', headerTitle: 'Creator studio', tabBarIcon: ({ color, size }) => <Ionicons name="aperture-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="bookings" options={{ title: 'Bookings', tabBarIcon: ({ color, size }) => <Ionicons name="receipt-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" color={color as string} size={size} /> }} />
    </Tabs>
  );
}
