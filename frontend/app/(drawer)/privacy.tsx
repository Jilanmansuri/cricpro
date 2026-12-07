import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../components/Theme';
import { useDrawerStore } from '../../store/drawerStore';
import { HamburgerIcon } from '../../components/Icons';
import Card from '../../components/Card';

export default function PrivacyScreen() {
  const { colors } = useTheme();
  const openDrawer = useDrawerStore((state) => state.openDrawer);
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { borderBottomColor: colors.border, paddingTop: insets.top + (Platform.OS === 'ios' ? 8 : 12) }]}>
        <TouchableOpacity onPress={openDrawer} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Open drawer">
          <HamburgerIcon color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Privacy Policy</Text>
        <View style={{ width: 22 }} />
      </View>
      <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.title, { color: colors.text }]}>Privacy Policy</Text>
      <Text style={[styles.updated, { color: colors.textMuted }]}>Last Updated: July 2026</Text>

      <Card style={styles.card}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>1. Information We Collect</Text>
        <Text style={[styles.bodyText, { color: colors.textMuted }]}>
          CricStats Pro collects account information (username, email, password hashes) to authenticate profiles. We also process scorecard images uploaded via Tesseract OCR to calculate match data.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>2. How We Protect Your Data</Text>
        <Text style={[styles.bodyText, { color: colors.textMuted }]}>
          Your images are securely stored in Cloudinary and credentials are fully encrypted. We enforce JSON Web Token validations for all database access requests.
        </Text>

        <Text style={[styles.sectionTitle, { color: colors.text }]}>3. Data Deletion</Text>
        <Text style={[styles.bodyText, { color: colors.textMuted }]}>
          You can delete any player profiles, teams, or scorecards at any time. To request complete account erasure, contact us at support@cricstats.pro.
        </Text>
      </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  content: {
    padding: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 4,
  },
  updated: {
    fontSize: 12,
    marginBottom: 20,
  },
  card: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 16,
    marginBottom: 8,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 18,
  },
});
