import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { Card, Pill, PrimaryButton } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function QuizScreen() {
  const { bookId, title } = useLocalSearchParams<{ bookId: string; title?: string }>();
  const router = useRouter();
  const [chapters, setChapters] = useState<any[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string | undefined>(undefined);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [quiz, setQuiz] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!bookId) return;
    api.getBook(bookId).then((res) => setChapters(res.chapters || [])).catch(() => {});
  }, [bookId]);

  const handleGenerate = async () => {
    if (!bookId) return;
    setLoading(true);
    setResult(null);
    setAnswers({});
    try {
      const created = await api.generateQuiz({
        book_id: bookId,
        chapter_id: selectedChapterId,
        difficulty,
        num_questions: 5,
      });
      setQuiz(created);
    } catch (err: any) {
      Alert.alert('Quiz Error', err?.message || 'Could not generate quiz.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!quiz) return;
    setLoading(true);
    try {
      const payload = (quiz.questions || []).map((q: any) => ({
        question_id: String(q.id),
        user_answer: answers[q.id] || '',
      }));
      const res = await api.submitQuiz(quiz.id, payload);
      setResult(res.attempt);
    } catch (err: any) {
      Alert.alert('Submit Error', err?.message || 'Failed to grade quiz.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>
        <Text style={styles.headerTitle}>AI Quiz Engine</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {!quiz ? (
          <Card>
            <Text style={styles.title}>{title || 'Test Your Understanding'}</Text>
            <Text style={styles.label}>Difficulty</Text>
            <View style={styles.rowWrap}>
              {(['easy', 'medium', 'hard'] as const).map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setDifficulty(d)}
                  style={[styles.chip, difficulty === d && { backgroundColor: COLORS.primary }]}
                >
                  <Text style={[styles.chipText, difficulty === d && { color: '#FFFFFF' }]}>{d.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>

            {chapters.length > 0 && (
              <>
                <Text style={[styles.label, { marginTop: 14 }]}>Chapter Scope</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  <Pressable
                    onPress={() => setSelectedChapterId(undefined)}
                    style={[styles.chip, !selectedChapterId && { backgroundColor: COLORS.primary }]}
                  >
                    <Text style={[styles.chipText, !selectedChapterId && { color: '#FFFFFF' }]}>Full Book</Text>
                  </Pressable>
                  {chapters.map((ch) => (
                    <Pressable
                      key={ch.id}
                      onPress={() => setSelectedChapterId(ch.id)}
                      style={[styles.chip, selectedChapterId === ch.id && { backgroundColor: COLORS.primary }]}
                    >
                      <Text style={[styles.chipText, selectedChapterId === ch.id && { color: '#FFFFFF' }]}>
                        Ch {ch.chapter_number}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}

            <PrimaryButton
              title="Generate 5-Question Quiz"
              icon="sparkles"
              loading={loading}
              onPress={handleGenerate}
              style={{ marginTop: 18 }}
            />
          </Card>
        ) : result ? (
          <View style={{ gap: 12 }}>
            <Card variant="purple">
              <Text style={styles.scoreBig}>{Math.round(result.score_percent)}%</Text>
              <Text style={styles.scoreSub}>
                {result.correct_count} / {result.total_questions} Correct • +{result.xp_earned} XP
              </Text>
              {result.weak_concepts?.length > 0 && (
                <View style={styles.rowWrap}>
                  {result.weak_concepts.map((wc: string, idx: number) => (
                    <Pill key={idx} label={`Review: ${wc}`} color={COLORS.orangeSoft} textColor={COLORS.text} />
                  ))}
                </View>
              )}
            </Card>

            {(result.answers || []).map((a: any, idx: number) => (
              <Card key={idx} variant={a.is_correct ? 'mint' : 'cream'}>
                <Text style={styles.qText}>{idx + 1}. {a.question}</Text>
                <Text style={styles.ansLine}>Your answer: {a.user_answer || '—'}</Text>
                <Text style={styles.ansLine}>Correct: {a.correct_answer}</Text>
                {a.explanation ? <Text style={styles.expText}>{a.explanation}</Text> : null}
              </Card>
            ))}

            <PrimaryButton title="Take Another Quiz" onPress={() => { setQuiz(null); setResult(null); }} />
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {(quiz.questions || []).map((q: any, idx: number) => (
              <Card key={q.id}>
                <Pill label={q.concept || 'Concept'} color={COLORS.primarySoft} textColor={COLORS.primary} />
                <Text style={styles.qText}>{idx + 1}. {q.question}</Text>
                {q.type === 'mcq' && q.options?.length > 0 ? (
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {q.options.map((opt: string) => {
                      const selected = answers[q.id] === opt;
                      return (
                        <Pressable
                          key={opt}
                          onPress={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          style={[styles.optBtn, selected && styles.optSelected]}
                        >
                          <Text style={[styles.optText, selected && { color: '#FFFFFF' }]}>{opt}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <TextInput
                    value={answers[q.id] || ''}
                    onChangeText={(txt) => setAnswers((prev) => ({ ...prev, [q.id]: txt }))}
                    placeholder="Write your short answer..."
                    placeholderTextColor={COLORS.textMuted}
                    multiline
                    style={styles.shortInput}
                  />
                )}
              </Card>
            ))}
            <PrimaryButton title="Submit Quiz" loading={loading} onPress={handleSubmit} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  container: { padding: SPACING.md, paddingBottom: 40 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADII.pill, backgroundColor: COLORS.cream },
  chipText: { fontSize: 12, fontWeight: '800', color: COLORS.text },
  qText: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 8, lineHeight: 22 },
  optBtn: { padding: 12, borderRadius: RADII.md, backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border },
  optSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  optText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  shortInput: { marginTop: 10, backgroundColor: COLORS.background, borderRadius: RADII.md, borderWidth: 1, borderColor: COLORS.border, padding: 12, minHeight: 80, textAlignVertical: 'top', color: COLORS.text },
  scoreBig: { fontSize: 36, fontWeight: '900', color: COLORS.primary },
  scoreSub: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginTop: 4, marginBottom: 8 },
  ansLine: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginTop: 6 },
  expText: { fontSize: 13, color: COLORS.textMuted, marginTop: 6, lineHeight: 19 },
});
