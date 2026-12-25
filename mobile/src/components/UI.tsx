import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII, SHADOWS, SPACING } from '../theme/tokens';

export function Card({
  children,
  style,
  variant = 'surface',
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  variant?: 'surface' | 'cream' | 'purple' | 'mint' | 'orange';
}) {
  const bgMap = {
    surface: COLORS.surface,
    cream: COLORS.cream,
    purple: COLORS.primarySoft,
    mint: COLORS.mintSoft,
    orange: COLORS.orangeSoft,
  };
  return (
    <View style={[styles.card, { backgroundColor: bgMap[variant] }, style]}>
      {children}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  icon,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: 'primary' | 'orange' | 'mint' | 'outline';
  style?: ViewStyle;
}) {
  const isOutline = variant === 'outline';
  const bg =
    variant === 'primary'
      ? COLORS.primary
      : variant === 'orange'
      ? COLORS.orange
      : variant === 'mint'
      ? COLORS.mint
      : 'transparent';
  const textColor =
    variant === 'primary'
      ? '#FFFFFF'
      : variant === 'outline'
      ? COLORS.primary
      : COLORS.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderWidth: isOutline ? 1.5 : 0,
          borderColor: COLORS.primary,
          opacity: disabled ? 0.5 : pressed ? 0.88 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <View style={styles.buttonInner}>
          {icon && <Ionicons name={icon} size={18} color={textColor} style={{ marginRight: 8 }} />}
          <Text style={[styles.buttonText, { color: textColor }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function ProgressBar({
  progress,
  color = COLORS.primary,
  height = 8,
}: {
  progress: number;
  color?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(100, progress));
  return (
    <View style={[styles.progressTrack, { height }]}>
      <View style={[styles.progressFill, { width: `${clamped}%`, backgroundColor: color, height }]} />
    </View>
  );
}

export function Pill({
  label,
  color = COLORS.primarySoft,
  textColor = COLORS.primary,
}: {
  label: string;
  color?: string;
  textColor?: string;
}) {
  return (
    <View style={[styles.pill, { backgroundColor: color }]}>
      <Text style={[styles.pillText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  subtitle,
  actionTitle,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  actionTitle?: string;
  onAction?: () => void;
}) {
  return (
    <Card variant="cream" style={styles.emptyCard}>
      <View style={styles.emptyIconWrap}>
        <Ionicons name={icon} size={32} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySubtitle}>{subtitle}</Text>
      {actionTitle && onAction && (
        <PrimaryButton title={actionTitle} onPress={onAction} style={{ marginTop: 14 }} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.lg,
    padding: SPACING.md,
    ...SHADOWS.card,
  },
  button: {
    borderRadius: RADII.md,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  progressTrack: {
    width: '100%',
    backgroundColor: '#ECE4D8',
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  progressFill: {
    borderRadius: RADII.pill,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
