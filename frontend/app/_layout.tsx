import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments, useRootNavigationState } from 'expo-router';
import { ActivityIndicator, View, AppState } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { ThemeProvider, useTheme } from '../components/Theme';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { prewarmBackend } from '../services/api';
import { SyncManager } from '../services/SyncManager';
import * as Updates from 'expo-updates';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';

SplashScreen.preventAutoHideAsync().catch(() => {});

const NavigationLayout = () => {
  const { isAuthenticated, isLoading, restoreSession } = useAuthStore();
  const { isOnboardingCompleted, isSettingsLoaded, loadSettings } = useSettingsStore();
  const { colors } = useTheme();
  const segments = useSegments() as string[];
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();

  // Load user settings, sessions on mount and proactively pre-warm Render cloud backend
  useEffect(() => {
    loadSettings();
    restoreSession();
    // Non-blocking Render cloud wake-up ping
    prewarmBackend();

    // Check for EAS OTA updates in production and apply seamlessly
    if (!__DEV__) {
      Updates.checkForUpdateAsync()
        .then(async (res) => {
          await AsyncStorage.setItem('@cricstats_last_update_check', new Date().toISOString()).catch(() => {});
          if (res.isAvailable) {
            await AsyncStorage.setItem('@cricstats_last_update_installed', new Date().toISOString()).catch(() => {});
            await Updates.fetchUpdateAsync();
            await Updates.reloadAsync();
          }
        })
        .catch(() => {});
    }

    // Keep backend warm every 2.5 minutes while app is active
    const keepAliveTimer = setInterval(() => {
      prewarmBackend();
    }, 2.5 * 60 * 1000);

    // Also wake up and flush pending offline matches when app returns to foreground
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        prewarmBackend();
        if (useAuthStore.getState().isAuthenticated) {
          SyncManager.syncPendingMatches().catch(() => {});
        }
      }
    });

    return () => {
      clearInterval(keepAliveTimer);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    // Wait until root navigation state is mounted AND both settings & session are fully loaded
    if (!rootNavigationState?.key || isLoading || !isSettingsLoaded) return;

    // Smoothly hide native CricPro splash screen once ready
    SplashScreen.hideAsync().catch(() => {});

    const inAuthGroup = segments[0] === '(auth)';
    const inDrawerGroup = segments[0] === '(drawer)';

    if (!isAuthenticated) {
      if (!isOnboardingCompleted && segments[1] !== 'onboarding') {
        router.replace('/(auth)/onboarding');
      } else if (isOnboardingCompleted && !inAuthGroup) {
        router.replace('/(auth)/login');
      }
    } else {
      SyncManager.syncPendingMatches().catch(() => {});
      // Authenticated user: navigate to main drawer/tabs if on auth screen (except optional profile-setup)
      if (inAuthGroup && segments[1] !== 'profile-setup') {
        router.replace('/(drawer)/(tabs)');
      }
    }
  }, [isAuthenticated, isLoading, isSettingsLoaded, isOnboardingCompleted, segments, rootNavigationState?.key]);

  const isAuthGroup = segments[0] === '(auth)';
  const showLoadingOverlay = isLoading || !isSettingsLoaded;

  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(drawer)" options={{ headerShown: false }} />

        <Stack.Screen name="player-career" options={{ headerShown: true, title: 'Player Profile', headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text }} />
        <Stack.Screen name="team-profile" options={{ headerShown: true, title: 'Team Profile', headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text }} />
        <Stack.Screen name="tournament-details" options={{ headerShown: true, title: 'Tournament Details', headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text }} />
        <Stack.Screen name="match-details" options={{ headerShown: true, title: 'Match Details', headerStyle: { backgroundColor: colors.surface }, headerTintColor: colors.text }} />
        <Stack.Screen name="matches" options={{ headerShown: false }} />
        <Stack.Screen name="team-h2h" options={{ headerShown: false }} />
      </Stack>
      
      {showLoadingOverlay && (
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}
    </View>
  );
};

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <NavigationLayout />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
