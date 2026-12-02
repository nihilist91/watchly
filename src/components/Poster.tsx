import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { hash } from '@/lib/sagaLogic';
import { IMG } from '@/lib/tmdb';
import type { Kind } from '@/lib/types';
import { POSTER_TINTS, radius } from '@/theme';

/** Poster art from TMDB, or a tinted placeholder with the title's initials when offline / unknown. */
export function Poster({
  path,
  title,
  kind = 'movie',
  width,
  style,
  size = 'w342',
  rounded = radius.md,
}: {
  path: string | null | undefined;
  title: string;
  kind?: Kind;
  width: number;
  style?: StyleProp<ViewStyle>;
  size?: 'w154' | 'w342' | 'w500';
  rounded?: number;
}) {
  const height = Math.round(width * 1.5);
  const uri = IMG(path, size);
  const [deep, bright] = POSTER_TINTS[hash(title) % POSTER_TINTS.length];
  const initials = title
    .replace(/[^0-9A-Za-z\u00C0-\u024F\u0600-\u06FF ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 || /\d/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <View style={[{ width, height, borderRadius: rounded, overflow: 'hidden', backgroundColor: deep }, style]}>
      {!uri && (
        <>
          <View style={{ position: 'absolute', width: width * 1.4, height: width * 1.4, borderRadius: width, backgroundColor: bright, opacity: 0.35, top: -width * 0.5, right: -width * 0.6 }} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6 }}>
            <Ionicons name={kind === 'movie' ? 'film-outline' : 'tv-outline'} size={width * 0.22} color="rgba(255,255,255,0.55)" />
            {width >= 70 ? (
              <Text numberOfLines={3} style={{ color: '#fff', fontWeight: '800', fontSize: Math.max(11, width * 0.105), textAlign: 'center', marginTop: 6 }}>
                {title}
              </Text>
            ) : (
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: width * 0.22, marginTop: 2 }}>{initials}</Text>
            )}
          </View>
        </>
      )}
      {uri && <Image source={{ uri }} style={{ width, height }} contentFit="cover" transition={180} cachePolicy="disk" recyclingKey={uri} />}
    </View>
  );
}
