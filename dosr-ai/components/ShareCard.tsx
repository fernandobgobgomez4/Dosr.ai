// ShareCard — Entry #1 as a 9:16 story card, in the user's accent. Ported
// from the Pro Lab (stage C). Name off by default; the site never goes on
// it; nothing that reads as a dosing recommendation.
//
// Sharing the IMAGE needs react-native-view-shot, a native module this build
// does not carry yet (it ships with the next store build, not by OTA). Until
// it is installed, Share sends the text of the card; once `captureRef` is
// available the same button shares the PNG through expo-sharing.
import React, { useRef, useState } from 'react';
import { Modal, Share, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { Bounce } from './Bounce';
import { Icon } from './Icon';
import { LogoMark } from './ProUnlock';
import { useTheme } from '../lib/ThemeContext';
import { RADIUS, SIZE, SPACE, fonts, DARK_PALETTE } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useAppData } from '../lib/AppDataContext';
import type { Dose } from '../lib/streak';
import { useOnAccent } from './nutrition/kit';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function entryDate(d: Dose): Date {
  const m = d.date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
}
function time12(hhmm: string | undefined): string {
  const m = hhmm?.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  const h = +m[1];
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

// view-shot, if this build has it. Resolved once, never throws.
type Capture = (ref: React.RefObject<View | null>, opts: { format: 'png'; quality: number }) => Promise<string>;
let captureRef: Capture | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  captureRef = (require('react-native-view-shot') as { captureRef: Capture }).captureRef;
} catch {
  captureRef = null;
}

export default function ShareCard({
  visible,
  entry,
  onClose,
}: {
  visible: boolean;
  entry: Dose | null;
  onClose: () => void;
}) {
  const { colors, accent } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const { nickname } = useAppData();
  const { width: screenW } = useWindowDimensions();
  const [withName, setWithName] = useState(false);
  const [busy, setBusy] = useState(false);
  const cardRef = useRef<View>(null);

  const name = nickname.trim();
  const when = entry ? entryDate(entry) : new Date();
  const doseLine = entry ? `${entry.amount ?? ''} ${entry.unit ?? ''}`.trim() : '';
  const line1 = entry ? [entry.route?.toUpperCase(), time12(entry.time)].filter(Boolean).join(' · ') : '';
  const line2 = `${MONTHS[when.getMonth()]} ${when.getDate()}, ${when.getFullYear()} · STREAK 1`;

  // The card is 9:16; as wide as the screen allows with room for the controls.
  const cardW = Math.min(screenW - 64, 300);
  const cardH = (cardW * 16) / 9;
  const k = cardW / 300;

  const share = async () => {
    haptic('medium');
    setBusy(true);
    try {
      if (captureRef && cardRef.current) {
        const uri = await captureRef(cardRef, { format: 'png', quality: 1 });
        const Sharing = await import('expo-sharing');
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Entry #1' });
          return;
        }
      }
      const text = [
        `Entry #1 · Day one.`,
        entry ? `${entry.peptide}${doseLine ? ` · ${doseLine}` : ''}` : '',
        line2,
        'Logged with DOSR-AI · dosrai.com',
      ]
        .filter(Boolean)
        .join('\n');
      await Share.share({ message: text });
    } catch {
      // the user backed out of the share sheet, or it isn't available here
    } finally {
      setBusy(false);
    }
  };

  const mono = (size: number, color: string) => ({
    fontSize: size * k,
    fontFamily: fonts.mono,
    fontWeight: '500' as const,
    letterSpacing: 0.08 * size * k,
    color,
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingLeft: SPACE.xl, paddingRight: SPACE.lg, paddingTop: SPACE.sm }}>
          <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, letterSpacing: 1.4, color: colors.mutedHi }}>SHARE · ENTRY #1</Text>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="x" size={15} color={colors.mutedHi} strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.lg, paddingHorizontal: SPACE.xl }}>
          {/* The card. Fixed dark ground whatever the Look: it is an image. */}
          <View
            ref={cardRef}
            collapsable={false}
            style={{
              width: cardW,
              height: cardH,
              borderRadius: 22 * k,
              overflow: 'hidden',
              backgroundColor: DARK_PALETTE.bg,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.1)',
              padding: 24 * k,
            }}
          >
            {/* the accent glow: concentric discs stand in for the lab's blur */}
            {[1, 0.78, 0.56, 0.34].map((r, i) => (
              <View
                key={r}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: cardW / 2 - 200 * r * k,
                  top: cardH * 0.36 - 200 * r * k,
                  width: 400 * r * k,
                  height: 400 * r * k,
                  borderRadius: 200 * r * k,
                  backgroundColor: accent.glow,
                  opacity: 0.1 + i * 0.07,
                }}
              />
            ))}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 * k }}>
              <LogoMark px={30 * k} accent={accent.base} blade="#e6efe8" disc="#0c0f0c" dot={accent.hi} />
              <Text style={{ fontSize: 15 * k, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.5 * k, color: '#fff' }}>
                DOSR<Text style={{ color: accent.base }}>-AI</Text>
              </Text>
            </View>
            <Text style={[mono(20, accent.base), { fontWeight: '700', marginTop: 24 * k, letterSpacing: 3.6 * k, fontFamily: fonts.bold }]}>ENTRY #1</Text>
            <Text style={{ fontSize: 54 * k, lineHeight: 52 * k, fontWeight: '900', fontFamily: fonts.black, letterSpacing: -2.1 * k, color: '#fff', marginTop: SPACE.md * k }}>
              Day one.
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 * k, marginTop: SPACE.lg * k, flexWrap: 'wrap' }}>
              <Text style={{ fontSize: 24 * k, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.5 * k, color: '#fff' }}>{entry?.peptide ?? ''}</Text>
              {!!doseLine && <Text style={{ fontSize: 16 * k, fontWeight: '700', fontFamily: fonts.mono, color: accent.base }}>{doseLine}</Text>}
            </View>
            <View style={{ marginTop: SPACE.lg * k, gap: 4 * k }}>
              {!!line1 && <Text style={mono(11, '#8b8b95')}>{line1}</Text>}
              <Text style={mono(11, '#8b8b95')}>{line2}</Text>
              {withName && !!name && <Text style={mono(11, '#8b8b95')}>{`${name.toUpperCase()}'S LOG`}</Text>}
            </View>
            <View style={{ flex: 1 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={mono(10.5, '#5c5c66')}>LOGGED WITH DOSR-AI</Text>
              <Text style={mono(10.5, '#8b8b95')}>dosrai.com</Text>
            </View>
          </View>

          {/* Name on the card: off by default */}
          {!!name && (
            <Pressable
              onPress={() => {
                haptic('tick');
                setWithName((v) => !v);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm }}
              accessibilityRole="switch"
              accessibilityState={{ checked: withName }}
            >
              <View
                style={{
                  width: 36,
                  height: 22,
                  borderRadius: RADIUS.md,
                  padding: 2,
                  backgroundColor: withName ? colors.em : colors.sub,
                  alignItems: withName ? 'flex-end' : 'flex-start',
                }}
              >
                <View style={{ width: 18, height: 18, borderRadius: RADIUS.pill, backgroundColor: withName ? onAccent : colors.mutedHi }} />
              </View>
              <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.text }}>Include my name on the card</Text>
            </Pressable>
          )}
        </View>

        <View style={{ paddingHorizontal: SPACE.xl, paddingBottom: SPACE.md, gap: SPACE.sm }}>
          <Bounce
            onPress={share}
            disabled={busy}
            haptic={null}
            style={{ width: '100%', backgroundColor: colors.em, minHeight: 50, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.7 : 1 }}
          >
            <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.2, color: onAccent }}>{busy ? 'Sharing…' : 'Share'}</Text>
          </Bounce>
          <Text style={{ fontSize: SIZE.xs, lineHeight: 15, fontFamily: fonts.regular, color: colors.muted, textAlign: 'center' }}>
            {captureRef ? 'Instagram story, Reddit, or save to Photos.' : 'Shares the card as text in this build; the image comes with the next app update.'}
          </Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
