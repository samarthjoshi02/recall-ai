import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { Card, PrimaryButton } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function ReaderScreen() {
  const { bookId, page } = useLocalSearchParams<{ bookId: string; page?: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  const [currentPage, setCurrentPage] = useState(Math.max(1, Number(page || 1)));
  const [totalPages, setTotalPages] = useState(1);
  const [pageText, setPageText] = useState('');
  const [loading, setLoading] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const soundRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      clearInterval(timer);
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  useEffect(() => {
    if (!bookId) return;
    setLoading(true);
    api
      .getBookPage(bookId, currentPage)
      .then((res) => {
        setPageText(res.text);
        setTotalPages(res.total_pages || 1);
      })
      .catch((err) => Alert.alert('Reader Error', err?.message || 'Could not load page.'))
      .finally(() => setLoading(false));
  }, [bookId, currentPage]);

  const saveProgress = async (targetPage: number, pagesDelta: number) => {
    if (!bookId) return;
    try {
      await api.updateProgress(bookId, targetPage, seconds, pagesDelta);
      setSeconds(0);
    } catch {
      // Non-blocking progress sync
    }
  };

  const goPage = async (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === currentPage) return;
    await saveProgress(clamped, 1);
    setCurrentPage(clamped);
  };

  const handleBookmark = async () => {
    if (!bookId) return;
    try {
      await api.createBookmark(bookId, {
        page_number: currentPage,
        kind: 'bookmark',
        note: `Bookmarked at page ${currentPage}`,
      });
      Alert.alert('Bookmarked', `Page ${currentPage} saved to your bookmarks.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to save bookmark.');
    }
  };

  const handleListen = async () => {
    if (speaking && soundRef.current) {
      await soundRef.current.stopAsync();
      setSpeaking(false);
      return;
    }
    if (!pageText) return;
    setSpeaking(true);
    try {
      const res = await api.textToSpeech(pageText.slice(0, 1200), profile?.preferred_language || 'en-IN');
      if (!res.audio_base64) throw new Error('No audio returned');
      const uri = `${FileSystem.cacheDirectory}tts_page_${Date.now()}.wav`;
      await FileSystem.writeAsStringAsync(uri, res.audio_base64, { encoding: FileSystem.EncodingType.Base64 });
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true });
      soundRef.current = sound;
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          setSpeaking(false);
        }
      });
    } catch (err: any) {
      setSpeaking(false);
      Alert.alert('Voice Playback', err?.message || 'Sarvam TTS unavailable.');
    }
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable
          onPress={async () => {
            await saveProgress(currentPage, 0);
            router.back();
          }}
          style={styles.iconBtn}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>

        <View style={styles.timerPill}>
          <Ionicons name="time-outline" size={14} color={COLORS.primary} />
          <Text style={styles.timerText}>{formatTime(seconds)} • Pg {currentPage}/{totalPages}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={handleListen} style={styles.iconBtn}>
            <Ionicons name={speaking ? 'stop-circle' : 'volume-high-outline'} size={20} color={COLORS.primary} />
          </Pressable>
          <Pressable onPress={handleBookmark} style={styles.iconBtn}>
            <Ionicons name="bookmark-outline" size={20} color={COLORS.primary} />
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <Card style={styles.pageCard}>
            <Text style={styles.pageText}>{pageText}</Text>
          </Card>
        )}
      </ScrollView>

      <View style={styles.bottomBar}>
        <PrimaryButton
          title="Prev"
          variant="outline"
          disabled={currentPage <= 1}
          onPress={() => goPage(currentPage - 1)}
          style={{ flex: 1 }}
        />
        <PrimaryButton
          title="Ask AI"
          variant="orange"
          icon="chatbubbles-outline"
          onPress={() => router.push({ pathname: '/book/chat', params: { bookId } })}
          style={{ flex: 1.2 }}
        />
        <PrimaryButton
          title="Next"
          disabled={currentPage >= totalPages}
          onPress={() => goPage(currentPage + 1)}
          style={{ flex: 1 }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: SPACING.md },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' },
  timerPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.primarySoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADII.pill },
  timerText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  content: { padding: SPACING.md, paddingBottom: 24 },
  pageCard: { padding: 20, minHeight: 420 },
  pageText: { fontSize: 16, lineHeight: 26, color: COLORS.text },
  bottomBar: { flexDirection: 'row', gap: 10, padding: SPACING.md, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
});
