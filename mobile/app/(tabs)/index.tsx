import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { Card, EmptyState, Pill, ProgressBar } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function DashboardScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load dashboard.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [])
  );

  const summary = data?.summary || {};
  const goalPct = Math.min(
    100,
    Math.round(((summary.today_minutes || 0) / Math.max(1, summary.daily_goal_minutes || 20)) * 100)
  );
  const trend = data?.retention_trend || [];
  const maxTrendMin = Math.max(10, ...trend.map((t: any) => t.minutes || 0));

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadDashboard(true)} tintColor={COLORS.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>Hello, {profile?.full_name || summary.full_name || 'Reader'}</Text>
            <Text style={styles.tagline}>Read it. Understand it. Remember it.</Text>
          </View>
          <View style={styles.streakPill}>
            <Ionicons name="flame" size={16} color={COLORS.orange} />
            <Text style={styles.streakText}>{summary.current_streak || 0}d</Text>
          </View>
        </View>

        {loading && !data ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : error ? (
          <EmptyState icon="cloud-offline-outline" title="Connection Issue" subtitle={error} actionTitle="Retry" onAction={() => loadDashboard()} />
        ) : (
          <>
            {/* Daily Goal Card */}
            <Card variant="purple" style={styles.goalCard}>
              <View style={styles.rowBetween}>
                <View>
                  <Pill label="TODAY'S GOAL" color="#FFFFFF" textColor={COLORS.primary} />
                  <Text style={styles.goalValue}>
                    {summary.today_minutes || 0} / {summary.daily_goal_minutes || 20} min
                  </Text>
                  <Text style={styles.goalSub}>{summary.today_pages || 0} pages read today</Text>
                </View>
                <View style={styles.xpCircle}>
                  <Text style={styles.xpNum}>{summary.xp_points || 0}</Text>
                  <Text style={styles.xpLabel}>XP</Text>
                </View>
              </View>
              <View style={{ marginTop: 14 }}>
                <ProgressBar progress={goalPct} color={COLORS.primary} height={10} />
              </View>
            </Card>

            {/* Quick Stats Grid */}
            <View style={styles.statsGrid}>
              <Card variant="cream" style={styles.statBox}>
                <Ionicons name="book" size={20} color={COLORS.primary} />
                <Text style={styles.statNum}>{summary.total_books || 0}</Text>
                <Text style={styles.statLabel}>Books</Text>
              </Card>
              <Card variant="mint" style={styles.statBox}>
                <Ionicons name="layers" size={20} color={COLORS.success} />
                <Text style={styles.statNum}>{summary.flashcards_due || 0}</Text>
                <Text style={styles.statLabel}>Cards Due</Text>
              </Card>
              <Card variant="orange" style={styles.statBox}>
                <Ionicons name="checkmark-done" size={20} color={COLORS.text} />
                <Text style={styles.statNum}>{summary.avg_quiz_score || 0}%</Text>
                <Text style={styles.statLabel}>Quiz Avg</Text>
              </Card>
              <Card style={styles.statBox}>
                <Ionicons name="sparkles" size={20} color={COLORS.primary} />
                <Text style={styles.statNum}>{summary.concepts_mastered || 0}</Text>
                <Text style={styles.statLabel}>Mastered</Text>
              </Card>
            </View>

            {/* Continue Reading */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Continue Reading</Text>
              <Pressable onPress={() => router.push('/(tabs)/library')}>
                <Text style={styles.seeAll}>Library</Text>
              </Pressable>
            </View>

            {(data?.continue_reading || []).length === 0 ? (
              <EmptyState
                icon="cloud-upload-outline"
                title="No books yet"
                subtitle="Upload your first PDF book to unlock Sarvam AI chat, quizzes, and flashcards."
                actionTitle="Upload a Book"
                onAction={() => router.push('/(tabs)/library')}
              />
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {data.continue_reading.map((book: any) => (
                  <Pressable key={book.id} onPress={() => router.push(`/book/${book.id}`)}>
                    <Card style={styles.bookCard}>
                      <View style={[styles.bookSpine, { backgroundColor: book.cover_color || COLORS.primary }]}>
                        <Ionicons name="book-outline" size={22} color="#FFFFFF" />
                      </View>
                      <Text style={styles.bookTitle} numberOfLines={2}>
                        {book.title}
                      </Text>
                      <Text style={styles.bookAuthor} numberOfLines={1}>
                        {book.author}
                      </Text>
                      <View style={{ marginTop: 10 }}>
                        <ProgressBar progress={book.progress_percent || 0} color={book.cover_color || COLORS.primary} height={6} />
                        <Text style={styles.bookProgress}>
                          Page {book.current_page || 1} of {book.total_pages || 1}
                        </Text>
                      </View>
                    </Card>
                  </Pressable>
                ))}
              </ScrollView>
            )}

            {/* 7-Day Activity */}
            <Text style={[styles.sectionTitle, { marginTop: 22, marginBottom: 10 }]}>7-Day Reading Activity</Text>
            <Card>
              <View style={styles.chartRow}>
                {trend.map((day: any) => {
                  const h = Math.max(8, Math.round(((day.minutes || 0) / maxTrendMin) * 76));
                  return (
                    <View key={day.date} style={styles.barCol}>
                      <Text style={styles.barVal}>{day.minutes > 0 ? `${Math.round(day.minutes)}m` : ''}</Text>
                      <View style={[styles.barFill, { height: h, backgroundColor: day.minutes > 0 ? COLORS.primary : COLORS.border }]} />
                      <Text style={styles.barLabel}>{day.label}</Text>
                    </View>
                  );
                })}
              </View>
            </Card>

            {/* Recommendations */}
            {(data?.recommendations || []).length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { marginTop: 22, marginBottom: 10 }]}>Recommended Next</Text>
                <View style={{ gap: 10 }}>
                  {data.recommendations.map((rec: any, idx: number) => (
                    <Pressable
                      key={idx}
                      onPress={() => {
                        if (rec.type === 'flashcards') router.push('/(tabs)/memory');
                        else router.push('/(tabs)/library');
                      }}
                    >
                      <Card variant="cream" style={styles.recCard}>
                        <Ionicons
                          name={rec.type === 'flashcards' ? 'layers-outline' : rec.type === 'teach_back' ? 'mic-outline' : 'book-outline'}
                          size={22}
                          color={COLORS.primary}
                        />
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={styles.recTitle}>{rec.title}</Text>
                          <Text style={styles.recSub}>{rec.subtitle}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                      </Card>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: SPACING.md, paddingBottom: 36 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  greeting: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  tagline: { fontSize: 13, color: COLORS.primary, fontWeight: '600', marginTop: 2 },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  streakText: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  goalCard: { marginBottom: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  goalValue: { fontSize: 24, fontWeight: '900', color: COLORS.text, marginTop: 8 },
  goalSub: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  xpCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  xpNum: { fontSize: 18, fontWeight: '900', color: COLORS.primary },
  xpLabel: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  statBox: { width: '48.4%', padding: 14, gap: 4 },
  statNum: { fontSize: 22, fontWeight: '900', color: COLORS.text, marginTop: 4 },
  statLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  seeAll: { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  bookCard: { width: 175, padding: 14 },
  bookSpine: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  bookTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, minHeight: 38 },
  bookAuthor: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  bookProgress: { fontSize: 11, color: COLORS.textMuted, marginTop: 6, fontWeight: '600' },
  chartRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 110, paddingTop: 12 },
  barCol: { alignItems: 'center', flex: 1 },
  barVal: { fontSize: 10, color: COLORS.textMuted, marginBottom: 4, fontWeight: '700' },
  barFill: { width: 18, borderRadius: 6 },
  barLabel: { fontSize: 11, color: COLORS.textMuted, marginTop: 6, fontWeight: '700' },
  recCard: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  recTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  recSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
});
