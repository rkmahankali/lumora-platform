import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic, useFonts } from '@expo-google-fonts/instrument-serif';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { RuntimeProvider } from '@/lib/runtime';

export default function RootLayout() {
  // Render straight away; headlines fall back to the system font until the serif loads.
  useFonts({ InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic });
  return (
    <RuntimeProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerBackTitle: 'Back' }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ title: 'Find creators' }} />
        <Stack.Screen name="creator/[id]" options={{ title: 'Creator' }} />
        <Stack.Screen name="book" options={{ title: 'Book your crew' }} />
        <Stack.Screen name="booking/[id]" options={{ title: 'Booking' }} />
        <Stack.Screen name="signin" options={{ title: 'Sign in', presentation: 'modal' }} />
      </Stack>
    </RuntimeProvider>
  );
}
