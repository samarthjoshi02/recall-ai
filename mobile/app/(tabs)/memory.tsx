import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { Card, EmptyState, Pill, PrimaryButton } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function MemoryStudioScreen() {
  const router = useRouter();
  const [dueCards, setDueCards] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({ new: 0, learning: 0, weak: 0, mastered: 0 });
  const [flipped, setFlipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadDue = async () => {
    setLoading(true);
    try {
      const res = await api.getDueFlashcards();
      setDueCards(res.due_flashcards || []);
      setStats(res.stats || { new: 0, learning: 0, weak: 0, mastered: 0 });
      setFlipped(false);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not load Memory Studio.');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadDue();
    }, [])
  );

  const currentCard = dueCards[0];

  const handleRate = async (rating: 'forgot' | 'hard' | 'good' | 'easy') => {
    if (!currentCard || submitting) return;
    setSubmitting(true);
    try {
      await api.reviewFlashcard(currentCard.id, rating);
      setDueCards((prev) => prev.slice(1));
      setFlipped(false);
      if (dueCards.length <= 1) {
        await loadDue();
      }
    } catch (err: any) {
      Alert.alert('Review Error', err?.message || 'Failed to save review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Memory Studio</Text>
        <Text style={styles.subtitle}>Adaptive spaced repetition to lock concepts into long-term memory.</Text>

        <View style={styles.statsRow}>
          <Card variant="purple" style={styles.statPill}>
            <Text style={styles.statNum}>{dueCards.length}</Text>
            <Text style={styles.statLbl}>Due</Text>
          </Card>
          <Card variant="mint" style={styles.statPill}>
            <Text style={styles.statNum}>{stats.mastered || 0}</Text>
            <Text style={styles.statLbl}>Mastered</Text>
          </Card>
          <Card variant="orange" style={styles.statPill}>
            <Text style={styles.statNum}>{stats.weak || 0}</Text>
            <Text style={styles.statLbl}>Weak</Text>
          </Card>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : !currentCard ? (
          <EmptyState
            icon="checkmark-circle-outline"
            title="All caught up!"
            subtitle="You have zero flashcards due right now. Open a book in your Library to generate new cards."
            actionTitle="Go to Library"
            onAction={() => router.push('/(tabs)/library')}
          />
        ) : (
          <View style={{ marginTop: 8 }}>
            <Pressable onPress={() => setFlipped(!flipped)}>
              <Card variant={flipped ? 'mint' : 'surface'} style={styles.flashcard}>
                <View style={styles.cardTop}>
                  <Pill label={currentCard.concept || 'Concept'} color={COLORS.primarySoft} textColor={COLORS.primary} />
                  {currentCard.page_reference && (
                    <Text style={styles.pageRef}>Page {currentCard.page_reference}</Text>
                  )}
                </View>

                <Text style={styles.cardSide}>{flipped ? 'ANSWER' : 'QUESTION'}</Text>
                <Text style={styles.cardText}>
                  {flipped ? currentCard.back_answer : currentCard.front_question}
                </Text>

                <View style={styles.tapHint}>
                  <Ionicons name="sync-outline" size={16} color={COLORS.textMuted} />
                  <Text style={styles.tapHintText}>
                    {flipped ? 'Tap to see question' : 'Tap card to reveal answer'}
                  </Text>
                </View>
              </Card>
            </Pressable>

            {flipped ? (
              <View style={styles.ratingGrid}>
                <Pressable style={[styles.rateBtn, { backgroundColor: COLORS.dangerSoft }]} onPress={() => handleRate('forgot')}>
                  <Text style={[styles.rateTitle, { color: COLORS.danger }]}>Forgot</Text>
                  <Text style={styles.rateSub}>10 min</Text>
                </Pressable>
                <Pressable style={[styles.rateBtn, { backgroundColor: COLORS.orangeSoft }]} onPress={() => handleRate('hard')}>
                  <Text style={[styles.rateTitle, { color: COLORS.text }]}>Hard</Text>
                  <Text style={styles.rateSub}>12 hrs</Text>
                </Pressable>
                <Pressable style={[styles.rateBtn, { backgroundColor: COLORS.primarySoft }]} onPress={() => handleRate('good')}>
                  <Text style={[styles.rateTitle, { color: COLORS.primary }]}>Good</Text>
                  <Text style={styles.rateSub}>1-6 days</Text>
                </Pressable>
                <Pressable style={[styles.rateBtn, { backgroundColor: COLORS.mintSoft }]} onPress={() => handleRate('easy')}>
                  <Text style={[styles.rateTitle, { color: COLORS.success }]}>Easy</Text>
                  <Text style={styles.rateSub}>4+ days</Text>
                </Pressable>
              </View>
            ) : (
              <PrimaryButton title="Show Answer" onPress={() => setFlipped(true)} style={{ marginTop: 16 }} />
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: SPACING.md, paddingBottom: 36 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, marginBottom: 16 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  statPill: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  statNum: { fontSize: 20, fontWeight: '900', color: COLORS.text },
  statLbl: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  flashcard: { minHeight: 260, justifyContent: 'space-between', padding: 20 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pageRef: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  cardSide: { fontSize: 11, fontWeight: '800', color: COLORS.primary, letterSpacing: 1.2, marginTop: 16 },
  cardText: { fontSize: 19, fontWeight: '700', color: COLORS.text, lineHeight: 27, marginVertical: 16 },
  tapHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tapHintText: { fontSize: 12, color: COLORS.textMuted, fontWeight: '600' },
  ratingGrid: { flexDirection: 'row', gap: 8, marginTop: 16 },
  rateBtn: { flex: 1, paddingVertical: 12, borderRadius: RADII.md, alignItems: 'center' },
  rateTitle: { fontSize: 14, fontWeight: '800' },
  rateSub: { fontSize: 11, color: COLORS.textMuted, marginTop: 2 },
});
