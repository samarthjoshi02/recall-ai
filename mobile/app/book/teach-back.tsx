import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { Card, Pill, PrimaryButton } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function TeachBackScreen() {
  const { bookId, title } = useLocalSearchParams<{ bookId: string; title?: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  const [concept, setConcept] = useState('');
  const [explanation, setExplanation] = useState('');
  const [inputMode, setInputMode] = useState<'text' | 'voice'>('text');
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    if (!bookId) return;
    api.getTeachBackHistory(bookId).then((res) => setHistory(res.attempts || [])).catch(() => {});
  }, [bookId]);

  const toggleRecord = async () => {
    if (recording) {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecording(null);
      if (!uri) return;
      try {
        setEvaluating(true);
        const fd = new FormData();
        fd.append('file', { uri, name: 'teachback.m4a', type: 'audio/m4a' } as any);
        fd.append('language_code', profile?.preferred_language || 'unknown');
        const stt = await api.speechToText(fd);
        if (stt.transcript) {
          setExplanation((prev) => (prev ? `${prev} ${stt.transcript}` : stt.transcript));
          setInputMode('voice');
        }
      } catch (err: any) {
        Alert.alert('Voice Error', err?.message || 'Sarvam STT failed.');
      } finally {
        setEvaluating(false);
      }
    } else {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow microphone access to explain by voice.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording: rec } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      setRecording(rec);
    }
  };

  const handleEvaluate = async () => {
    if (!bookId) return;
    if (concept.trim().length < 2 || explanation.trim().length < 10) {
      Alert.alert('More Detail Needed', 'Enter a concept name and explain it in at least a sentence.');
      return;
    }
    setEvaluating(true);
    try {
      const res = await api.evaluateTeachBack({
        book_id: bookId,
        concept_prompt: concept.trim(),
        user_explanation: explanation.trim(),
        input_mode: inputMode,
      });
      setEvaluation(res.evaluation);
      setHistory((prev) => [res.evaluation, ...prev]);
    } catch (err: any) {
      Alert.alert('Evaluation Error', err?.message || 'Could not evaluate explanation.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Teach Me Back</Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Card variant="cream">
          <Text style={styles.introTitle}>Feynman Technique • {title || 'Your Book'}</Text>
          <Text style={styles.introSub}>
            Explain a concept from the book in your own words (text or voice). Sarvam AI checks your accuracy against the book.
          </Text>
        </Card>

        <Card style={{ marginTop: 12 }}>
          <Text style={styles.label}>Concept You Are Explaining</Text>
          <TextInput
            value={concept}
            onChangeText={setConcept}
            placeholder="e.g., Spaced Repetition, Compound Interest..."
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
          />

          <View style={styles.rowBetween}>
            <Text style={styles.label}>Your Explanation</Text>
            <Pressable onPress={toggleRecord} style={[styles.voiceBtn, recording && { backgroundColor: COLORS.danger }]}>
              <Ionicons name={recording ? 'stop' : 'mic'} size={15} color="#FFFFFF" />
              <Text style={styles.voiceBtnTxt}>{recording ? 'Stop' : 'Speak'}</Text>
            </Pressable>
          </View>

          <TextInput
            value={explanation}
            onChangeText={(t) => {
              setExplanation(t);
              setInputMode('text');
            }}
            placeholder="Explain it as if teaching a friend..."
            placeholderTextColor={COLORS.textMuted}
            multiline
            style={[styles.input, { minHeight: 120, textAlignVertical: 'top' }]}
          />

          <PrimaryButton
            title="Evaluate My Understanding"
            icon="checkmark-done-outline"
            loading={evaluating}
            onPress={handleEvaluate}
            style={{ marginTop: 10 }}
          />
        </Card>

        {evaluation && (
          <View style={{ gap: 10, marginTop: 16 }}>
            <Card variant="purple">
              <View style={styles.scoreRow}>
                <View style={styles.scoreBox}>
                  <Text style={styles.scoreNum}>{evaluation.overall_score}%</Text>
                  <Text style={styles.scoreLbl}>Overall</Text>
                </View>
                <View style={styles.scoreBox}>
                  <Text style={styles.scoreNum}>{evaluation.accuracy_score}%</Text>
                  <Text style={styles.scoreLbl}>Accuracy</Text>
                </View>
                <View style={styles.scoreBox}>
                  <Text style={styles.scoreNum}>{evaluation.completeness_score}%</Text>
                  <Text style={styles.scoreLbl}>Completeness</Text>
                </View>
              </View>
              {evaluation.supporting_pages?.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                  {evaluation.supporting_pages.map((pg: number) => (
                    <Pill key={pg} label={`Source: Page ${pg}`} color="#FFFFFF" textColor={COLORS.primary} />
                  ))}
                </View>
              )}
            </Card>

            {evaluation.strengths?.length > 0 && (
              <Card variant="mint">
                <Text style={styles.secHead}>What You Nailed</Text>
                {evaluation.strengths.map((s: string, i: number) => (
                  <Text key={i} style={styles.bullet}>✓ {s}</Text>
                ))}
              </Card>
            )}

            {evaluation.missing_points?.length > 0 && (
              <Card variant="orange">
                <Text style={styles.secHead}>Missing Points</Text>
                {evaluation.missing_points.map((m: string, i: number) => (
                  <Text key={i} style={styles.bullet}>• {m}</Text>
                ))}
              </Card>
            )}

            {evaluation.misconceptions?.length > 0 && (
              <Card style={{ backgroundColor: COLORS.dangerSoft }}>
                <Text style={[styles.secHead, { color: COLORS.danger }]}>Misconceptions to Fix</Text>
                {evaluation.misconceptions.map((mc: string, i: number) => (
                  <Text key={i} style={styles.bullet}>! {mc}</Text>
                ))}
              </Card>
            )}

            <Card>
              <Text style={styles.secHead}>Coach Suggestion</Text>
              <Text style={styles.bullet}>{evaluation.suggestions}</Text>
            </Card>
          </View>
        )}

        {history.length > 0 && (
          <View style={{ marginTop: 22 }}>
            <Text style={styles.secHead}>Understanding Over Time</Text>
            <View style={{ gap: 8 }}>
              {history.slice(0, 5).map((h) => (
                <Card key={h.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', color: COLORS.text }}>{h.concept_prompt}</Text>
                    <Text style={{ fontSize: 12, color: COLORS.textMuted }}>{h.input_mode.toUpperCase()} mode</Text>
                  </View>
                  <Pill label={`${h.overall_score}%`} color={COLORS.primarySoft} textColor={COLORS.primary} />
                </Card>
              ))}
            </View>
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
  introTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  introSub: { fontSize: 13, color: COLORS.textMuted, marginTop: 4, lineHeight: 19 },
  label: { fontSize: 13, fontWeight: '800', color: COLORS.text, marginBottom: 6, marginTop: 8 },
  input: { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADII.sm, padding: 12, fontSize: 14, color: COLORS.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 6 },
  voiceBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.orange, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.pill },
  voiceBtnTxt: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-around' },
  scoreBox: { alignItems: 'center' },
  scoreNum: { fontSize: 24, fontWeight: '900', color: COLORS.primary },
  scoreLbl: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  secHead: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginBottom: 6 },
  bullet: { fontSize: 14, color: COLORS.text, lineHeight: 20, marginBottom: 4 },
});
