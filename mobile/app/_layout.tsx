import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ensureMapReady } from '../lib/mbtiles';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 60 * 2, // 2 hours — permit data doesn't change minute-to-minute
    },
  },
});

export default function RootLayout() {
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    ensureMapReady().then(() => setMapReady(true));
  }, []);

  if (!mapReady) return null; // splash screen covers this via expo-splash-screen

  return (
    <QueryClientProvider client={queryClient}>
      <Stack screenOptions={{ headerShown: false }} />
    </QueryClientProvider>
  );
}
