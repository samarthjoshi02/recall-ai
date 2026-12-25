import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { Card, EmptyState, Pill, PrimaryButton, ProgressBar } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function LibraryScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const [books, setBooks] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  const loadBooks = async (q?: string) => {
    setLoading(true);
    try {
      const res = await api.listBooks(q);
      setBooks(res.books || []);
      setBanner(null);
    } catch (err: any) {
      const msg = err?.message || 'Failed to load library.';
      setBanner({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadBooks(search);
    }, [])
  );

  const handleUploadPdf = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.length) return;

      const asset = picked.assets[0];
      setUploading(true);
      setBanner({ type: 'info', text: `Processing "${asset.name || 'book.pdf'}" with PyMuPDF & Sarvam AI...` });

      const formData = new FormData();
      if (Platform.OS === 'web') {
        const webFile = (asset as any).file;
        if (webFile) {
          formData.append('file', webFile, asset.name || 'book.pdf');
        } else {
          const blob = await (await fetch(asset.uri)).blob();
          formData.append('file', blob, asset.name || 'book.pdf');
        }
      } else {
        formData.append('file', {
          uri: asset.uri,
          name: asset.name || 'book.pdf',
          type: 'application/pdf',
        } as any);
      }
      formData.append('language', profile?.preferred_language || 'en-IN');

      const res = await api.uploadBook(formData);
      const okMsg = `Book Ready! Extracted ${res.chapters_count} chapters and ${res.chunks_count} searchable passages.`;
      setBanner({ type: 'info', text: okMsg });
      Alert.alert('Book Ready!', okMsg);
      await loadBooks(search);
    } catch (err: any) {
      const msg = err?.message || 'Could not process PDF.';
      setBanner({ type: 'error', text: msg });
      Alert.alert('Upload Failed', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (book: any) => {
    Alert.alert('Delete Book', `Remove "${book.title}" and all its flashcards/notes?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteBook(book.id);
            setBooks((prev) => prev.filter((b) => b.id !== book.id));
          } catch (err: any) {
            Alert.alert('Error', err?.message || 'Could not delete book.');
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Smart Library</Text>
        <PrimaryButton
          title={uploading ? 'Processing...' : 'Upload PDF'}
          icon="cloud-upload-outline"
          loading={uploading}
          onPress={handleUploadPdf}
          style={{ paddingVertical: 10, paddingHorizontal: 14 }}
        />
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={COLORS.textMuted} />
        <TextInput
          value={search}
          onChangeText={(txt) => {
            setSearch(txt);
            loadBooks(txt);
          }}
          placeholder="Search books by title or author..."
          placeholderTextColor={COLORS.textMuted}
          style={styles.searchInput}
        />
      </View>

      {banner && (
        <View
          style={[
            styles.banner,
            { backgroundColor: banner.type === 'error' ? COLORS.dangerSoft : COLORS.mintSoft },
          ]}
        >
          <Text style={[styles.bannerText, { color: banner.type === 'error' ? COLORS.danger : COLORS.text }]}>
            {banner.text}
          </Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => loadBooks(search)} tintColor={COLORS.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {loading && books.length === 0 ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : books.length === 0 ? (
          <EmptyState
            icon="library-outline"
            title="Your bookshelf is empty"
            subtitle="Upload any PDF book to read, chat with Sarvam AI, generate quizzes, and build flashcards."
            actionTitle="Upload Your First PDF"
            onAction={handleUploadPdf}
          />
        ) : (
          books.map((book) => (
            <Pressable key={book.id} onPress={() => router.push(`/book/${book.id}`)}>
              <Card style={styles.bookRow}>
                <View style={[styles.cover, { backgroundColor: book.cover_color || COLORS.primary }]}>
                  <Ionicons name="book" size={24} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.bookTitle} numberOfLines={1}>
                      {book.title}
                    </Text>
                    <Pressable onPress={() => handleDelete(book)} hitSlop={10}>
                      <Ionicons name="trash-outline" size={18} color={COLORS.textMuted} />
                    </Pressable>
                  </View>
                  <Text style={styles.bookAuthor} numberOfLines={1}>
                    {book.author}
                  </Text>
                  <View style={styles.metaRow}>
                    <Pill
                      label={book.processing_status === 'ready' ? `${book.total_pages} pages` : book.processing_status}
                      color={book.processing_status === 'ready' ? COLORS.mintSoft : COLORS.orangeSoft}
                      textColor={COLORS.text}
                    />
                    <Text style={styles.pctText}>{Math.round(book.progress_percent || 0)}%</Text>
                  </View>
                  <ProgressBar progress={book.progress_percent || 0} color={book.cover_color || COLORS.primary} height={6} />
                </View>
              </Card>
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.md,
    marginBottom: 12,
    paddingHorizontal: 14,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: { flex: 1, paddingVertical: 11, paddingLeft: 10, fontSize: 14, color: COLORS.text },
  list: { padding: SPACING.md, gap: 12, paddingBottom: 36 },
  bookRow: { flexDirection: 'row', alignItems: 'center' },
  cover: { width: 58, height: 78, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  bookTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, flex: 1 },
  bookAuthor: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 6 },
  pctText: { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  banner: {
    marginHorizontal: SPACING.md,
    marginBottom: 8,
    padding: 12,
    borderRadius: RADII.md,
  },
  bannerText: { fontSize: 13, fontWeight: '700' },
});
