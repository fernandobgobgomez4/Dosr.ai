// Progress's photo strip: the first and latest photo side by side, or a way to take the first one.
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { SignedImage } from '../SignedImage';
import { A, BOLD, useKit } from '../nutrition/kit';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { parseLocalDate } from '../../lib/dates';
import { useBodyLogs } from '../../lib/AppDataContext';
import { KeepsFlame } from './Sheets';

const shortDate = (d: string) => parseLocalDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function Shot({ path, label }: { path: string; label: string }) {
  const kit = useKit();
  return (
    <View style={{ flex: 1, gap: SPACE.sm }}>
      <SignedImage path={path} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: RADIUS.md, backgroundColor: kit.tile }} contentFit="cover" />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }}>{label}</Text>
    </View>
  );
}

export function PhotoStrip({ onAdd }: { onAdd: () => void }) {
  const kit = useKit();
  const { progressPhotos } = useBodyLogs();
  const photos = useMemo(() => [...(progressPhotos || [])].sort((a, b) => (a.date < b.date ? -1 : 1)), [progressPhotos]);
  const last = photos[photos.length - 1];
  if (!last)
    return (
      <Pressable onPress={() => { haptic('light'); onAdd(); }} accessibilityRole="button" accessibilityLabel="Take your first progress photo" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line, borderStyle: 'dashed', backgroundColor: kit.card, padding: SPACE.md }}>
        <View style={{ width: 52, height: 64, borderRadius: RADIUS.md, backgroundColor: kit.tile, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="camera" size={20} color={kit.white} strokeWidth={2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: SIZE.md, ...BOLD, color: kit.white }}>Take your first photo</Text>
          <Text style={{ fontSize: SIZE.xs, color: kit.text, fontFamily: fonts.regular }}>{"In four weeks it's the one you compare against."}</Text>
          <KeepsFlame style={{ justifyContent: 'flex-start', marginTop: SPACE.xs }} />
        </View>
      </Pressable>
    );
  // "Then": the photo nearest four weeks before the latest (never the latest itself).
  const aim = parseLocalDate(last.date).getTime() - 28 * 864e5;
  const then = photos.filter((p) => p.id !== last.id).sort((a, b) => Math.abs(parseLocalDate(a.date).getTime() - aim) - Math.abs(parseLocalDate(b.date).getTime() - aim))[0];
  return (
    <Pressable onPress={() => { haptic('light'); onAdd(); }} accessibilityRole="button" accessibilityLabel="Your photos, then and now. Open" style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, padding: SPACE.md, gap: SPACE.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, color: A.muted }}>{then ? 'THEN AND NOW' : 'YOUR FIRST PHOTO'}</Text>
        <Icon name="chevR" size={14} color={A.muted} strokeWidth={2.2} />
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE.md }}>
        {then ? <Shot path={then.dataUrl} label={`THEN · ${shortDate(then.date).toUpperCase()}`} /> : (
          <View style={{ flex: 1, aspectRatio: 3 / 4, borderRadius: RADIUS.md, borderWidth: 1, borderStyle: 'dashed', borderColor: kit.line, alignItems: 'center', justifyContent: 'center', padding: SPACE.md }}>
            <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular, textAlign: 'center' }}>Your next one lands here, next to the first.</Text>
          </View>
        )}
        <Shot path={last.dataUrl} label={`NOW · ${shortDate(last.date).toUpperCase()}`} />
      </View>
    </Pressable>
  );
}
