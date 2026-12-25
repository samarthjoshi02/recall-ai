import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { Card, Pill, PrimaryButton } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function SummaryScreen() {
  const { bookId, title } = useLocalSearchParams<{ bookId: string; title?: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  const [chapters, setChapters] = useState<any[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!bookId) return;
    api
      .getBook(bookId)
      .then((res) => {
        const chs = res.chapters || [];
        setChapters(chs);
        if (chs.length > 0) {
          setSelectedChapterId(chs[0].id);
          if (chs[0].summary_json) setSummary(chs[0].summary_json);
        }
      })
      .catch((err) => Alert.alert('Error', err?.message || 'Could not load chapters.'))
      .finally(() => setLoading(false));
  }, [bookId]);

  const handleGenerate = async () => {
    if (!bookId || !selectedChapterId) return;
    setGenerating(true);
    try {
      const res = await api.getChapterSummary(bookId, selectedChapterId);
      setSummary(res.summary);
    } catch (err: any) {
      Alert.alert('Summary Error', err?.message || 'Failed to generate summary.');
    } finally {
      setGenerating(false);
    }
  };

  const handleListen = async () => {
    if (!summary?.chapter_summary) return;
    try {
      const text = `${summary.chapter_summary} ${summary.simple_explanation || ''}`.slice(0, 1500);
      const res = await api.textToSpeech(text, profile?.preferred_language || 'en-IN');
      if (!res.audio_base64) return;
      const uri = `${FileSystem.cacheDirectory}sum_tts_${Date.now()}.wav`;
      await FileSystem.writeAsStringAsync(uri, res.audio_base64, { encoding: FileSystem.EncodingType.Base64 });
      await Audio.Sound.createAsync({ uri }, { shouldPlay: true });
    } catch (err: any) {
      Alert.alert('Voice Error', err?.message || 'Could not play summary audio.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>AI Summary Engine</Text>
        <Pressable onPress={handleListen} style={styles.iconBtn}>
          <Ionicons name="volume-high-outline" size={20} color={COLORS.primary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.bookLabel}>{title || 'Chapter Breakdown'}</Text>

        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={{ marginTop: 30 }} />
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
              {chapters.map((ch) => {
                const active = ch.id === selectedChapterId;
                return (
                  <Pressable
                    key={ch.id}
                    onPress={() => {
                      setSelectedChapterId(ch.id);
                      setSummary(ch.summary_json || null);
                    }}
                    style={[styles.chChip, active && { backgroundColor: COLORS.primary }]}
                  >
                    <Text style={[styles.chChipText, active && { color: '#FFFFFF' }]}>
                      Ch {ch.chapter_number}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <PrimaryButton
              title={summary ? 'Regenerate Summary' : 'Generate Chapter Summary'}
              icon="sparkles"
              loading={generating}
              onPress={handleGenerate}
              style={{ marginBottom: 16 }}
            />

            {summary && (
              <View style={{ gap: 12 }}>
                <Card variant="purple">
                  <Pill label="OVERVIEW" color="#FFFFFF" textColor={COLORS.primary} />
                  <Text style={styles.bodyText}>{summary.chapter_summary}</Text>
                </Card>

                <Card variant="mint">
                  <Pill label="SIMPLE EXPLANATION" color="#FFFFFF" textColor={COLORS.success} />
                  <Text style={styles.bodyText}>{summary.simple_explanation}</Text>
                </Card>

                <Card>
                  <Text style={styles.secHead}>Key Concepts</Text>
                  {(summary.key_concepts || []).map((kc: any, i: number) => (
                    <View key={i} style={styles.conceptItem}>
                      <Text style={styles.conceptName}>{kc.concept}</Text>
                      <Text style={styles.conceptExp}>{kc.explanation}</Text>
                    </View>
                  ))}
                </Card>

                <Card variant="cream">
                  <Text style={styles.secHead}>Real-Life Examples</Text>
                  {(summary.real_life_examples || []).map((ex: string, i: number) => (
                    <Text key={i} style={styles.bullet}>• {ex}</Text>
                  ))}
                </Card>

                <Card variant="orange">
                  <Text style={styles.secHead}>Important Takeaways</Text>
                  {(summary.important_takeaways || []).map((tk: string, i: number) => (
                    <Text key={i} style={styles.bullet}>✓ {tk}</Text>
                  ))}
                </Card>
              </View>
            )}
          </>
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
  bookLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textMuted, marginBottom: 10 },
  chChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADII.pill, backgroundColor: COLORS.cream },
  chChipText: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  bodyText: { fontSize: 15, lineHeight: 23, color: COLORS.text, marginTop: 10 },
  secHead: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  conceptItem: { marginBottom: 10 },
  conceptName: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  conceptExp: { fontSize: 14, color: COLORS.text, lineHeight: 20, marginTop: 2 },
  bullet: { fontSize: 14, color: COLORS.text, lineHeight: 21, marginBottom: 6 },
});
