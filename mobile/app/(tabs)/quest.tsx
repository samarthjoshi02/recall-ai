import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { Card, Pill, PrimaryButton, ProgressBar } from '../../src/components/UI';
import { COLORS, LANGUAGES, RADII, SPACING } from '../../src/theme/tokens';

export default function QuestScreen() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [dashboard, setDashboard] = useState<any>(null);

  const loadQuest = async () => {
    try {
      const res = await api.getDashboard();
      setDashboard(res);
    } catch {
      // Handled gracefully
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadQuest();
    }, [])
  );

  const changeLanguage = async (code: string) => {
    try {
      await api.updateProfile({ preferred_language: code });
      await refreshProfile();
      Alert.alert('Language Updated', `Sarvam AI responses & voice set to ${code}.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not update language.');
    }
  };

  const summary = dashboard?.summary || {};
  const challenges = dashboard?.daily_challenges || [];
  const achievements = dashboard?.achievements || [];
  const xp = summary.xp_points || profile?.xp_points || 0;
  const level = Math.floor(xp / 150) + 1;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Reading Quest</Text>

        <Card variant="purple" style={{ marginTop: 12 }}>
          <View style={styles.rowBetween}>
            <View>
              <Pill label={`LEVEL ${level} SCHOLAR`} color="#FFFFFF" textColor={COLORS.primary} />
              <Text style={styles.xpBig}>{xp} XP</Text>
              <Text style={styles.subText}>
                Current Streak: {summary.current_streak || 0}d • Best: {summary.longest_streak || 0}d
              </Text>
            </View>
            <Ionicons name="trophy" size={44} color={COLORS.orange} />
          </View>
        </Card>

        <Text style={styles.sectionTitle}>Daily Challenges</Text>
        <View style={{ gap: 10 }}>
          {challenges.map((c: any) => (
            <Card key={c.id} variant={c.completed ? 'mint' : 'surface'}>
              <View style={styles.rowBetween}>
                <Text style={styles.challengeTitle}>{c.title}</Text>
                <Pill label={`+${c.xp} XP`} color={COLORS.cream} textColor={COLORS.text} />
              </View>
              <View style={{ marginTop: 10 }}>
                <ProgressBar progress={c.progress || 0} color={c.completed ? COLORS.success : COLORS.primary} height={8} />
              </View>
            </Card>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Unlocked Badges</Text>
        {achievements.length === 0 ? (
          <Card variant="cream">
            <Text style={styles.subText}>Upload a book, ace a quiz, or maintain a 3-day streak to unlock badges!</Text>
          </Card>
        ) : (
          <View style={styles.badgeGrid}>
            {achievements.map((b: any) => (
              <Card key={b.id} variant="cream" style={styles.badgeCard}>
                <Ionicons name="ribbon" size={24} color={COLORS.primary} />
                <Text style={styles.badgeTitle}>{b.title}</Text>
                <Text style={styles.badgeDesc}>{b.description}</Text>
              </Card>
            ))}
          </View>
        )}

        <Text style={styles.sectionTitle}>Preferred Language (Sarvam AI)</Text>
        <View style={styles.langWrap}>
          {LANGUAGES.slice(0, 8).map((l) => {
            const active = (profile?.preferred_language || 'en-IN') === l.code;
            return (
              <Pressable
                key={l.code}
                onPress={() => changeLanguage(l.code)}
                style={[styles.langChip, active && { backgroundColor: COLORS.primary }]}
              >
                <Text style={[styles.langText, active && { color: '#FFFFFF' }]}>{l.native}</Text>
              </Pressable>
            );
          })}
        </View>

        <PrimaryButton title="Sign Out" variant="outline" icon="log-out-outline" onPress={signOut} style={{ marginTop: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: SPACING.md, paddingBottom: 40 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  xpBig: { fontSize: 28, fontWeight: '900', color: COLORS.text, marginTop: 8 },
  subText: { fontSize: 13, color: COLORS.textMuted, marginTop: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 22, marginBottom: 10 },
  challengeTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, flex: 1, marginRight: 8 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badgeCard: { width: '48.4%', padding: 14 },
  badgeTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginTop: 8 },
  badgeDesc: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  langWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADII.pill, backgroundColor: COLORS.cream },
  langText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
});
