import React from 'react';
import { Tabs } from 'expo-router';
import { useTheme } from '../../../components/Theme';
import { useDrawerStore } from '../../../store/drawerStore';
import { TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { HamburgerIcon } from '../../../components/Icons';

const HomeIcon = ({ color }: { color?: any }) => (
  <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <Path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8h5z" fill={color} />
  </Svg>
);

const PlayersIcon = ({ color }: { color?: any }) => (
  <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <Path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" fill={color} />
  </Svg>
);

const UploadIcon = ({ color }: { color?: any }) => (
  <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <Path d="M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z" fill={color} />
  </Svg>
);

const CompareIcon = ({ color }: { color?: any }) => (
  <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <Path
      d="M19.78 4.22a.75.75 0 0 0-1.06 0l-5.47 5.47-1.41-1.41 5.47-5.47a.75.75 0 0 0-1.06-1.06L10.79 7.22 8.67 5.1a2.25 2.25 0 0 0-3.18 0l-.71.71a2.25 2.25 0 0 0 0 3.18l2.12 2.12-5.47 5.47a.75.75 0 0 0 0 1.06l1.06 1.06a.75.75 0 0 0 1.06 0l5.47-5.47 1.41 1.41-5.47 5.47a.75.75 0 0 0 1.06 1.06l5.47-5.47 2.12 2.12a2.25 2.25 0 0 0 3.18 0l.71-.71a2.25 2.25 0 0 0 0-3.18l-2.12-2.12 5.47-5.47a.75.75 0 0 0 0-1.06l-1.06-1.06z"
      fill={color}
    />
  </Svg>
);

const StatsIcon = ({ color }: { color?: any }) => (
  <Svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <Path d="M16 11V3H8v6H2v12h20V11h-6zm-6-6h4v14h-4V5zm-6 6h4v8H4v-8zm16 8h-4v-6h4v6z" fill={color} />
  </Svg>
);

export default function TabsLayout() {
  const { colors, isDarkMode } = useTheme();
  const openDrawer = useDrawerStore((state) => state.openDrawer);
  const insets = useSafeAreaInsets();

  const renderHeaderLeft = () => (
    <TouchableOpacity
      onPress={openDrawer}
      style={{ marginLeft: 18 }}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel="Open navigation menu"
    >
      <HamburgerIcon color={colors.text} />
    </TouchableOpacity>
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerLeft: renderHeaderLeft,
        headerStyle: {
          backgroundColor: colors.background,
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 0,
        },
        headerTitleStyle: {
          color: colors.text,
          fontSize: 17,
          fontWeight: '700',
        },
        headerTitleAlign: 'center',
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          position: "absolute",
          bottom: Math.max(insets.bottom, 16),
          left: 16,
          right: 16,
          height: 64,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 32,
          elevation: isDarkMode ? 10 : 4,
          shadowColor: isDarkMode ? '#000000' : '#64748B',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: isDarkMode ? 0.35 : 0.10,
          shadowRadius: 10,
          paddingBottom: 0,
          paddingTop: 0,
        },
        tabBarItemStyle: {
          height: 64,
          justifyContent: 'center',
          alignItems: 'center',
          paddingTop: Platform.OS === 'ios' ? 12 : 8,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          marginTop: 4,
          marginBottom: Platform.OS === 'ios' ? 0 : 4,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarLabel: 'Home',
          tabBarIcon: ({ color }) => <HomeIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="players"
        options={{
          title: 'Players Search',
          tabBarLabel: 'Players',
          tabBarIcon: ({ color }) => <PlayersIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="upload"
        options={{
          title: 'Scan Scorecard',
          tabBarLabel: 'Upload',
          tabBarIcon: ({ color }) => <UploadIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="compare"
        options={{
          title: 'Player Comparison',
          tabBarLabel: 'Compare',
          tabBarIcon: ({ color }) => <CompareIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Leaderboard',
          tabBarLabel: 'Stats',
          tabBarIcon: ({ color }) => <StatsIcon color={color} />,
        }}
      />
    </Tabs>
  );
}
