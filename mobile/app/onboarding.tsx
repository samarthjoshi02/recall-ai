import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { api } from '../src/services/api';
import { useAuth } from '../src/context/AuthContext';
import { Card, PrimaryButton } from '../src/components/UI';
import { COLORS, LANGUAGES, RADII, SPACING } from '../src/theme/tokens';

const GOAL_MINUTES = [10, 20, 30, 45];
const INTERESTS = ['Science', 'History', 'Philosophy', 'Self-Growth', 'Tech & AI', 'Fiction', 'Finance', 'Biography'];

export default function OnboardingScreen() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name || '');
  const [goalMinutes, setGoalMinutes] = useState(20);
  const [language, setLanguage] = useState('en-IN');
  const [interests, setInterests] = useState<string[]>(['Self-Growth', 'Tech & AI']);
  const [saving, setSaving] = useState(false);

  const toggleInterest = (item: string) => {
    setInterests((prev) => (prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]));
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await api.updateProfile({
        full_name: name.trim() || 'Reader',
        daily_goal_minutes: goalMinutes,
        daily_goal_pages: Math.max(5, Math.round(goalMinutes * 0.75)),
        preferred_language: language,
        reading_interests: interests,
        onboarding_completed: true,
      });
      await refreshProfile();
      router.replace('/(tabs)');
    } catch (err: any) {
      Alert.alert('Could not save preferences', err?.message || 'Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Personalize RECALL</Text>
        <Text style={styles.subtitle}>Set your daily reading target and preferred language for Sarvam AI.</Text>

        <Card style={{ marginTop: 18 }}>
          <Text style={styles.sectionLabel}>Your Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="How should we greet you?"
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
          />

          <Text style={[styles.sectionLabel, { marginTop: 18 }]}>Daily Reading Goal</Text>
          <View style={styles.rowWrap}>
            {GOAL_MINUTES.map((m) => {
              const active = goalMinutes === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setGoalMinutes(m)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{m} min/day</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 18 }]}>Preferred Language (Sarvam Voice & Chat)</Text>
          <View style={styles.rowWrap}>
            {LANGUAGES.slice(0, 8).map((lang) => {
              const active = language === lang.code;
              return (
                <Pressable
                  key={lang.code}
                  onPress={() => setLanguage(lang.code)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{lang.native}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.sectionLabel, { marginTop: 18 }]}>Topics You Love</Text>
          <View style={styles.rowWrap}>
            {INTERESTS.map((item) => {
              const active = interests.includes(item);
              return (
                <Pressable
                  key={item}
                  onPress={() => toggleInterest(item)}
                  style={[styles.chip, active && styles.chipActiveMint]}
                >
                  <Text style={[styles.chipText, active && { color: COLORS.text }]}>{item}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <PrimaryButton title="Start Reading" icon="sparkles" onPress={handleFinish} loading={saving} style={{ marginTop: 22 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: SPACING.lg, paddingBottom: 40 },
  title: { fontSize: 28, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.textMuted, marginTop: 6, lineHeight: 20 },
  sectionLabel: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.text,
  },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.cream,
  },
  chipActive: { backgroundColor: COLORS.primary },
  chipActiveMint: { backgroundColor: COLORS.mint },
  chipText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
});
