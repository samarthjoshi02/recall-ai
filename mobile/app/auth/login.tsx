import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase, isSupabaseConfigured } from '../../src/services/supabase';
import { Card, PrimaryButton } from '../../src/components/UI';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function LoginScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(params.mode === 'signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (!isSupabaseConfigured) {
      const msg = 'Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in mobile/.env before signing in.';
      setErrorMsg(msg);
      Alert.alert('Configuration Required', msg);
      return;
    }
    if (!email.trim() || password.length < 6) {
      const msg = 'Enter a valid email and a password of at least 6 characters.';
      setErrorMsg(msg);
      Alert.alert('Check your details', msg);
      return;
    }

    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() || 'Reader' } },
        });
        if (error) throw error;
        if (!data.session) {
          const msg = 'Account created! Check your email to confirm your account, or disable "Confirm email" in Supabase Auth settings.';
          setInfoMsg(msg);
          Alert.alert('Account Created', msg);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to authenticate.';
      setErrorMsg(msg);
      Alert.alert('Authentication Error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={COLORS.text} />
        </Pressable>

        <Text style={styles.title}>{isSignUp ? 'Create your account' : 'Welcome back'}</Text>
        <Text style={styles.subtitle}>
          {isSignUp
            ? 'Start building a daily reading and memory habit.'
            : 'Pick up right where you left off.'}
        </Text>

        <Card style={{ marginTop: 22 }}>
          {isSignUp && (
            <View style={styles.field}>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Aarav Sharma"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
              />
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Minimum 6 characters"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              style={styles.input}
            />
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {infoMsg && (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>{infoMsg}</Text>
            </View>
          )}

          <PrimaryButton
            title={isSignUp ? 'Sign Up' : 'Sign In'}
            onPress={handleSubmit}
            loading={loading}
            style={{ marginTop: 8 }}
          />
        </Card>

        <Pressable onPress={() => setIsSignUp(!isSignUp)} style={styles.switchWrap}>
          <Text style={styles.switchText}>
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <Text style={{ color: COLORS.primary, fontWeight: '700' }}>
              {isSignUp ? 'Sign In' : 'Sign Up'}
            </Text>
          </Text>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, padding: SPACING.lg },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: { fontSize: 28, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 15, color: COLORS.textMuted, marginTop: 6 },
  field: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: COLORS.text,
  },
  switchWrap: { marginTop: 22, alignItems: 'center' },
  switchText: { fontSize: 14, color: COLORS.textMuted },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: RADII.sm,
    padding: 12,
    marginBottom: 10,
  },
  errorText: { fontSize: 13, fontWeight: '600', color: COLORS.danger },
  infoBox: {
    backgroundColor: COLORS.mintSoft,
    borderRadius: RADII.sm,
    padding: 12,
    marginBottom: 10,
  },
  infoText: { fontSize: 13, fontWeight: '600', color: COLORS.success },
});
