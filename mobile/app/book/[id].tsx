import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { Card, Pill, PrimaryButton, ProgressBar } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function BookDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ book: any; chapters: any[]; bookmarks: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [genCards, setGenCards] = useState(false);

  const loadBook = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.getBook(id);
      setData(res);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not load book.');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadBook();
    }, [id])
  );

  const handleGenerateFlashcards = async () => {
    if (!id) return;
    setGenCards(true);
    try {
      const res = await api.generateFlashcards({ book_id: id, count: 8 });
      Alert.alert('Flashcards Created!', `${res.count} flashcards added to Memory Studio.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to generate flashcards.');
    } finally {
      setGenCards(false);
    }
  };

  const book = data?.book;
  const chapters = data?.chapters || [];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {book?.title || 'Book Studio'}
        </Text>
        <View style={{ width: 38 }} />
      </View>

      {loading && !book ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : !book ? null : (
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          <Card variant="purple">
            <Text style={styles.bookTitle}>{book.title}</Text>
            <Text style={styles.bookAuthor}>{book.author}</Text>
            <View style={styles.rowBetween}>
              <Pill label={`Page ${book.current_page} / ${book.total_pages}`} color="#FFFFFF" textColor={COLORS.primary} />
              <Text style={styles.pct}>{Math.round(book.progress_percent || 0)}%</Text>
            </View>
            <View style={{ marginTop: 10 }}>
              <ProgressBar progress={book.progress_percent || 0} color={COLORS.primary} height={8} />
            </View>
            <PrimaryButton
              title={book.current_page > 1 ? `Continue Reading (Page ${book.current_page})` : 'Start Reading'}
              icon="book-outline"
              onPress={() =>
                router.push({
                  pathname: '/book/reader',
                  params: { bookId: book.id, page: String(book.current_page || 1) },
                })
              }
              style={{ marginTop: 14 }}
            />
          </Card>

          <Text style={styles.sectionTitle}>AI Learning Studio</Text>
          <View style={styles.toolsGrid}>
            <Pressable
              style={styles.toolWrap}
              onPress={() => router.push({ pathname: '/book/chat', params: { bookId: book.id, title: book.title } })}
            >
              <Card variant="mint" style={styles.toolCard}>
                <Ionicons name="chatbubbles" size={24} color={COLORS.success} />
                <Text style={styles.toolTitle}>Talk to Book</Text>
                <Text style={styles.toolSub}>RAG + Voice Citations</Text>
              </Card>
            </Pressable>

            <Pressable
              style={styles.toolWrap}
              onPress={() => router.push({ pathname: '/book/summary', params: { bookId: book.id, title: book.title } })}
            >
              <Card variant="cream" style={styles.toolCard}>
                <Ionicons name="document-text" size={24} color={COLORS.primary} />
                <Text style={styles.toolTitle}>AI Summaries</Text>
                <Text style={styles.toolSub}>Concepts & Examples</Text>
              </Card>
            </Pressable>

            <Pressable
              style={styles.toolWrap}
              onPress={() => router.push({ pathname: '/book/quiz', params: { bookId: book.id, title: book.title } })}
            >
              <Card variant="orange" style={styles.toolCard}>
                <Ionicons name="help-circle" size={24} color={COLORS.text} />
                <Text style={styles.toolTitle}>AI Quiz</Text>
                <Text style={styles.toolSub}>Test & Track Gaps</Text>
              </Card>
            </Pressable>

            <Pressable
              style={styles.toolWrap}
              onPress={() => router.push({ pathname: '/book/teach-back', params: { bookId: book.id, title: book.title } })}
            >
              <Card style={styles.toolCard}>
                <Ionicons name="mic" size={24} color={COLORS.primary} />
                <Text style={styles.toolTitle}>Teach Me Back</Text>
                <Text style={styles.toolSub}>Feynman Evaluation</Text>
              </Card>
            </Pressable>
          </View>

          <PrimaryButton
            title={genCards ? 'Generating Flashcards...' : 'Generate Flashcards for Memory Studio'}
            variant="mint"
            icon="layers-outline"
            loading={genCards}
            onPress={handleGenerateFlashcards}
            style={{ marginTop: 12 }}
          />

          <Text style={styles.sectionTitle}>Chapters ({chapters.length})</Text>
          <View style={{ gap: 8 }}>
            {chapters.map((ch) => (
              <Pressable
                key={ch.id}
                onPress={() =>
                  router.push({
                    pathname: '/book/reader',
                    params: { bookId: book.id, page: String(ch.start_page) },
                  })
                }
              >
                <Card style={styles.chapterRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.chTitle} numberOfLines={1}>
                      {ch.chapter_number}. {ch.title}
                    </Text>
                    <Text style={styles.chPages}>
                      Pages {ch.start_page} – {ch.end_page}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
                </Card>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text, flex: 1, textAlign: 'center', marginHorizontal: 8 },
  container: { padding: SPACING.md, paddingBottom: 40 },
  bookTitle: { fontSize: 22, fontWeight: '900', color: COLORS.text },
  bookAuthor: { fontSize: 14, color: COLORS.textMuted, marginTop: 4, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pct: { fontSize: 15, fontWeight: '900', color: COLORS.primary },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 22, marginBottom: 10 },
  toolsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  toolWrap: { width: '48.4%' },
  toolCard: { padding: 14, minHeight: 108, justifyContent: 'space-between' },
  toolTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 8 },
  toolSub: { fontSize: 12, color: COLORS.textMuted },
  chapterRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  chTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  chPages: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
});
