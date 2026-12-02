// Watchly building blocks on top of ui.tsx.
import { Ionicons } from '@expo/vector-icons';
import { Alert, I18nManager, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, ToastAndroid, View, type TextInputProps } from 'react-native';
import { t as tr } from '@/i18n/core';
import { useT } from '@/i18n/useT';
import type { Genre, Status } from '@/lib/types';
import { radius, useTheme } from '@/theme';
import { Chip, PressableScale, T, type IconName } from './ui';

export function toast(msg: string) {
  if (Platform.OS === 'android') ToastAndroid.show(msg, ToastAndroid.SHORT);
  else Alert.alert(msg);
}

export function confirm(title: string, body: string, okLabel: string, onOk: () => void, destructive = true) {
  Alert.alert(title, body, [
    { text: tr('common.cancel'), style: 'cancel' },
    { text: okLabel, style: destructive ? 'destructive' : 'default', onPress: onOk },
  ]);
}

export function Input({ style, ...rest }: TextInputProps) {
  const c = useTheme();
  return (
    <TextInput
      placeholderTextColor={c.textFaint}
      {...rest}
      style={[{ backgroundColor: c.surfaceAlt, color: c.text, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15.5, textAlign: I18nManager.isRTL ? 'right' : 'left' }, style]}
    />
  );
}

export function SearchBar({ value, onChange, placeholder, autoFocus, onSubmit }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean; onSubmit?: () => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceAlt, borderRadius: radius.md, paddingHorizontal: 12, gap: 8 }}>
      <Ionicons name="search" size={18} color={c.textFaint} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        autoFocus={autoFocus}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        style={{ flex: 1, color: c.text, paddingVertical: 11, fontSize: 15.5, textAlign: I18nManager.isRTL ? 'right' : 'left' }}
      />
      {!!value && (
        <Pressable onPress={() => onChange('')} hitSlop={10}>
          <Ionicons name="close-circle" size={18} color={c.textFaint} />
        </Pressable>
      )}
    </View>
  );
}

export function Label({ children, hint }: { children: string; hint?: string }) {
  return (
    <View style={{ marginBottom: 8 }}>
      <T v="label" muted style={{ fontSize: 13 }}>
        {children}
      </T>
      {hint ? (
        <T v="caption" faint style={{ marginTop: 2 }}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function ChoiceRow<V extends string | number>({ value, choices, onChange, color }: { value: V; choices: { v: V; l: string; icon?: IconName }[]; onChange: (v: V) => void; color?: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingEnd: 8 }}>
      {choices.map((ch) => (
        <Chip key={String(ch.v)} label={ch.l} icon={ch.icon} active={ch.v === value} onPress={() => onChange(ch.v)} color={color} />
      ))}
    </ScrollView>
  );
}

export function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  const c = useTheme();
  return (
    <PressableScale onPress={() => onChange(!value)} scaleTo={0.99} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, gap: 12 }}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {hint ? (
          <T v="caption" faint style={{ marginTop: 2 }}>
            {hint}
          </T>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.border }} thumbColor="#fff" />
    </PressableScale>
  );
}

export function Notice({ icon = 'information-circle', text, tone = 'info' }: { icon?: IconName; text: string; tone?: 'info' | 'warn' | 'danger' | 'success' }) {
  const c = useTheme();
  const map = { info: [c.primary, c.primarySoft], warn: [c.warn, c.warnSoft], danger: [c.danger, c.dangerSoft], success: [c.success, c.successSoft] }[tone];
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: map[1], borderRadius: radius.md, padding: 12 }}>
      <Ionicons name={icon} size={18} color={map[0]} style={{ marginTop: 1 }} />
      <T style={{ flex: 1, color: map[0], lineHeight: 20 }}>{text}</T>
    </View>
  );
}

export const STATUS_ICON: Record<Status, IconName> = { want: 'bookmark', watching: 'play-circle', watched: 'checkmark-circle', dropped: 'close-circle' };

export function StatusPill({ status, small }: { status: Status; small?: boolean }) {
  const c = useTheme();
  const t = useT();
  const col = c.status[status];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: col.bg, paddingHorizontal: small ? 7 : 10, paddingVertical: small ? 2 : 4, borderRadius: radius.pill, alignSelf: 'flex-start' }}>
      <Ionicons name={STATUS_ICON[status]} size={small ? 11 : 13} color={col.fg} />
      <Text style={{ color: col.fg, fontSize: small ? 10.5 : 12, fontWeight: '700' }}>{t(`status.${status}`)}</Text>
    </View>
  );
}

/** Star rating; `onChange` makes it interactive (tap the same star again for a half star / clear). */
export function Stars({ value, onChange, size = 18 }: { value: number | null; onChange?: (v: number | null) => void; size?: number }) {
  const c = useTheme();
  const v = value ?? 0;
  return (
    <View style={{ flexDirection: 'row', gap: size * 0.2 }}>
      {[1, 2, 3, 4, 5].map((i) => {
        const icon: IconName = v >= i ? 'star' : v >= i - 0.5 ? 'star-half' : 'star-outline';
        const star = <Ionicons name={icon} size={size} color={v >= i - 0.5 ? c.star : c.textFaint} style={{ transform: [{ scaleX: I18nManager.isRTL && icon === 'star-half' ? -1 : 1 }] }} />;
        if (!onChange) return <View key={i}>{star}</View>;
        return (
          <Pressable
            key={i}
            hitSlop={6}
            onPress={() => {
              // full → half → clear (only on the current top star)
              if (v === i) onChange(i - 0.5);
              else if (v === i - 0.5) onChange(i - 1 || null);
              else onChange(i);
            }}
          >
            {star}
          </Pressable>
        );
      })}
    </View>
  );
}

export function GenreChips({ genres, max = 3 }: { genres: Genre[]; max?: number }) {
  const c = useTheme();
  const t = useT();
  if (!genres.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {genres.slice(0, max).map((g) => (
        <View key={g} style={{ backgroundColor: c.surfaceAlt, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3 }}>
          <Text style={{ color: c.textMuted, fontSize: 11.5, fontWeight: '600' }}>{t.x(`genre.${g}`)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Small info line with an icon: "⏱ 2h 10m" */
export function Meta({ icon, text, color }: { icon: IconName; text: string; color?: string }) {
  const c = useTheme();
  if (!text) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={13} color={color ?? c.textMuted} />
      <T v="caption" style={{ color: color ?? c.textMuted }}>
        {text}
      </T>
    </View>
  );
}

export const kitStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
