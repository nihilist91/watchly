import { FlexWidget, TextWidget } from 'react-native-android-widget';

const BG = '#15141B';
const TILE = '#211F29';
const TEXT = '#F4F2F6';
const MUTED = '#A7A2AE';
const RED = '#FF5A5F';

export interface WidgetRow {
  title: string;
  what: string;
  when: string;
  uri: string;
}

/** Home-screen "Up next" (Android). Each row deep-links into Watchly. */
export function WatchlyWidget({ heading, rows, empty, add }: { heading: string; rows: WidgetRow[]; empty: string; add: string }) {
  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: BG, borderRadius: 24, padding: 12, flexDirection: 'column' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginBottom: 6 }}>
        <TextWidget text="🎬" style={{ fontSize: 15 }} />
        <TextWidget text={` ${heading}`} style={{ fontSize: 14, color: TEXT, fontWeight: '700' }} />
        <FlexWidget style={{ flex: 1 }} />
        <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: 'watchly:///add' }} style={{ backgroundColor: RED, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}>
          <TextWidget text={`+ ${add}`} style={{ fontSize: 12, color: '#FFFFFF', fontWeight: '700' }} />
        </FlexWidget>
      </FlexWidget>
      {rows.length === 0 ? (
        <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: 'watchly:///' }} style={{ flex: 1, width: 'match_parent', alignItems: 'center', justifyContent: 'center' }}>
          <TextWidget text={empty} style={{ fontSize: 13, color: MUTED }} maxLines={2} />
        </FlexWidget>
      ) : (
        rows.slice(0, 3).map((r, i) => (
          <FlexWidget
            key={i}
            clickAction="OPEN_URI"
            clickActionData={{ uri: r.uri }}
            style={{ width: 'match_parent', backgroundColor: TILE, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, marginTop: i ? 5 : 0, flexDirection: 'column' }}
          >
            <TextWidget text={r.title} style={{ fontSize: 13, color: TEXT, fontWeight: '700' }} maxLines={1} truncate="END" />
            <TextWidget text={[r.what, r.when].filter(Boolean).join('  ·  ')} style={{ fontSize: 11.5, color: MUTED }} maxLines={1} truncate="END" />
          </FlexWidget>
        ))
      )}
    </FlexWidget>
  );
}
