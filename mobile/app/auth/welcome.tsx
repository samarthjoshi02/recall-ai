import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, Pill, PrimaryButton } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

const HIGHLIGHTS = [
  { icon: 'book-outline' as const, title: 'Smart PDF Reader', desc: 'Auto-detected chapters, bookmarks, and reading timer.', bg: 'purple' as const },
  { icon: 'chatbubbles-outline' as const, title: 'Talk to Your Book', desc: 'Grounded answers with exact page citations via Sarvam AI.', bg: 'mint' as const },
  { icon: 'mic-outline' as const, title: 'Teach Me Back & Voice', desc: 'Explain concepts by voice in 11 Indian languages.', bg: 'orange' as const },
  { icon: 'layers-outline' as const, title: 'Memory Studio', desc: 'AI flashcards & spaced repetition that adapts to you.', bg: 'cream' as const },
];

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.logoBadge}>
            <Ionicons name="sparkles" size={30} color="#FFFFFF" />
          </View>
          <Pill label="SARVAM AI HACKATHON" color={COLORS.orangeSoft} textColor={COLORS.text} />
          <Text style={styles.brand}>RECALL</Text>
          <Text style={styles.tagline}>Read it. Understand it. Remember it.</Text>
          <Text style={styles.sub}>
            Your playful AI reading & memory companion that turns every book into lasting knowledge.
          </Text>
        </View>

        <View style={styles.grid}>
          {HIGHLIGHTS.map((item) => (
            <Card key={item.title} variant={item.bg} style={styles.featureCard}>
              <Ionicons name={item.icon} size={24} color={COLORS.text} />
              <Text style={styles.featureTitle}>{item.title}</Text>
              <Text style={styles.featureDesc}>{item.desc}</Text>
            </Card>
          ))}
        </View>

        <View style={styles.actions}>
          <PrimaryButton
            title="Get Started"
            icon="arrow-forward"
            onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'signup' } })}
          />
          <PrimaryButton
            title="I already have an account"
            variant="outline"
            onPress={() => router.push({ pathname: '/auth/login', params: { mode: 'signin' } })}
            style={{ marginTop: 12 }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: SPACING.lg, paddingBottom: 40 },
  hero: { alignItems: 'center', marginTop: 12, marginBottom: 24 },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: RADII.xl,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  brand: { fontSize: 36, fontWeight: '900', color: COLORS.text, letterSpacing: 1.5, marginTop: 10 },
  tagline: { fontSize: 16, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  sub: { fontSize: 14, color: COLORS.textMuted, textAlign: 'center', marginTop: 10, lineHeight: 21 },
  grid: { gap: 12 },
  featureCard: { padding: 16 },
  featureTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 8 },
  featureDesc: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, lineHeight: 19 },
  actions: { marginTop: 28 },
});
