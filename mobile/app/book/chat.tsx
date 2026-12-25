import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { Card, Pill } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: { page_number: number; excerpt: string }[];
  translated?: string;
}

const QUICK_PROMPTS = ['Summarize key idea', 'Explain simply', 'Give an example'];

export default function BookChatScreen() {
  const { bookId, title } = useLocalSearchParams<{ bookId: string; title?: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const sendMessage = async (textToSend?: string) => {
    const q = (textToSend ?? input).trim();
    if (!q || !bookId || sending) return;
    if (!textToSend) setInput('');

    const userMsg: ChatMsg = { id: `u_${Date.now()}`, role: 'user', content: q };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await api.chatWithBook({
        book_id: bookId,
        question: q,
        conversation_id: conversationId,
        language: profile?.preferred_language || 'en-IN',
      });
      setConversationId(res.conversation_id);
      const aiMsg: ChatMsg = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        citations: res.citations || [],
      };
      setMessages((prev) => [...prev, aiMsg]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err: any) {
      Alert.alert('Chat Error', err?.message || 'Could not reach Sarvam AI.');
    } finally {
      setSending(false);
    }
  };

  const toggleVoice = async () => {
    if (recording) {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      setRecording(null);
      if (!uri) return;
      try {
        setSending(true);
        const fd = new FormData();
        fd.append('file', { uri, name: 'question.m4a', type: 'audio/m4a' } as any);
        fd.append('language_code', profile?.preferred_language || 'unknown');
        const stt = await api.speechToText(fd);
        if (stt.transcript) {
          await sendMessage(stt.transcript);
        }
      } catch (err: any) {
        Alert.alert('Voice Error', err?.message || 'Sarvam STT failed.');
      } finally {
        setSending(false);
      }
    } else {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Allow microphone access to ask voice questions.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording: rec } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      setRecording(rec);
    }
  };

  const speakMessage = async (msg: ChatMsg) => {
    setPlayingId(msg.id);
    try {
      const res = await api.textToSpeech(msg.translated || msg.content, profile?.preferred_language || 'en-IN');
      if (!res.audio_base64) throw new Error('No audio returned');
      const uri = `${FileSystem.cacheDirectory}chat_tts_${Date.now()}.wav`;
      await FileSystem.writeAsStringAsync(uri, res.audio_base64, { encoding: FileSystem.EncodingType.Base64 });
      const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: true });
      sound.setOnPlaybackStatusUpdate((st) => {
        if (st.isLoaded && st.didJustFinish) setPlayingId(null);
      });
    } catch (err: any) {
      setPlayingId(null);
      Alert.alert('TTS Error', err?.message || 'Could not play audio.');
    }
  };

  const translateMsg = async (msg: ChatMsg) => {
    const target = profile?.preferred_language && profile.preferred_language !== 'en-IN' ? profile.preferred_language : 'hi-IN';
    try {
      const res = await api.translateText(msg.content, 'en-IN', target);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, translated: res.translated_text } : m)));
    } catch (err: any) {
      Alert.alert('Translation Error', err?.message || 'Sarvam Mayura translation failed.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </Pressable>
        <View style={{ flex: 1, marginHorizontal: 10 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>Talk to Your Book</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{title || 'Grounded Sarvam RAG'}</Text>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.chatArea} showsVerticalScrollIndicator={false}>
          {messages.length === 0 && (
            <Card variant="cream">
              <Text style={styles.welcomeMsg}>
                Ask anything about this book. RECALL searches your book's passages and answers with verified page citations.
              </Text>
              <View style={styles.quickRow}>
                {QUICK_PROMPTS.map((qp) => (
                  <Pressable key={qp} onPress={() => sendMessage(qp)} style={styles.quickChip}>
                    <Text style={styles.quickText}>{qp}</Text>
                  </Pressable>
                ))}
              </View>
            </Card>
          )}

          {messages.map((m) => (
            <View key={m.id} style={[styles.msgWrap, m.role === 'user' ? styles.msgUser : styles.msgAi]}>
              <Text style={[styles.msgText, m.role === 'user' && { color: '#FFFFFF' }]}>
                {m.translated || m.content}
              </Text>

              {m.role === 'assistant' && m.citations && m.citations.length > 0 && (
                <View style={styles.citationsRow}>
                  {m.citations.map((c, idx) => (
                    <Pill key={idx} label={`Page ${c.page_number}`} color={COLORS.primarySoft} textColor={COLORS.primary} />
                  ))}
                </View>
              )}

              {m.role === 'assistant' && (
                <View style={styles.msgActions}>
                  <Pressable onPress={() => speakMessage(m)} style={styles.miniAction}>
                    <Ionicons name={playingId === m.id ? 'volume-high' : 'volume-medium-outline'} size={15} color={COLORS.primary} />
                    <Text style={styles.miniActionTxt}>Listen</Text>
                  </Pressable>
                  <Pressable onPress={() => translateMsg(m)} style={styles.miniAction}>
                    <Ionicons name="language-outline" size={15} color={COLORS.primary} />
                    <Text style={styles.miniActionTxt}>Translate</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ))}
          {sending && <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 10 }} />}
        </ScrollView>

        <View style={styles.inputBar}>
          <Pressable onPress={toggleVoice} style={[styles.micBtn, recording && { backgroundColor: COLORS.danger }]}>
            <Ionicons name={recording ? 'stop' : 'mic'} size={20} color="#FFFFFF" />
          </Pressable>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={recording ? 'Listening...' : 'Ask a question about the book...'}
            placeholderTextColor={COLORS.textMuted}
            style={styles.input}
            onSubmitEditing={() => sendMessage()}
          />
          <Pressable onPress={() => sendMessage()} style={styles.sendBtn}>
            <Ionicons name="send" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  topBar: { flexDirection: 'row', alignItems: 'center', padding: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  headerSub: { fontSize: 12, color: COLORS.textMuted },
  chatArea: { padding: SPACING.md, gap: 12, paddingBottom: 20 },
  welcomeMsg: { fontSize: 14, color: COLORS.text, lineHeight: 21 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  quickChip: { backgroundColor: COLORS.surface, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.border },
  quickText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  msgWrap: { maxWidth: '88%', padding: 14, borderRadius: RADII.lg },
  msgUser: { alignSelf: 'flex-end', backgroundColor: COLORS.primary },
  msgAi: { alignSelf: 'flex-start', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  msgText: { fontSize: 15, lineHeight: 22, color: COLORS.text },
  citationsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  msgActions: { flexDirection: 'row', gap: 14, marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border },
  miniAction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  miniActionTxt: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
  micBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.orange, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, backgroundColor: COLORS.background, borderRadius: RADII.pill, paddingHorizontal: 16, paddingVertical: 10, fontSize: 14, color: COLORS.text },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
});
