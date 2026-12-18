// Progress photos (tab v2): a week-by-week time-lapse. Swipe the carousel, press
// play to run it like a flip-book, tap a photo for full screen. Photos stay on
// the phone unless backup is on.
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { Pressable } from '../../components/Pressable';
import { SignedImage } from '../../components/SignedImage';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, DARK_PALETTE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { useOnAccent } from '../../components/nutrition/kit';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { localDateStr } from '../../lib/dates';
import { useBodyLogs, usePrefs } from '../../lib/AppDataContext';
import { KeepsFlame, PSheet, pickProgressPhoto, redateProgressPhoto, weightOnDay } from '../../components/progress/Sheets';
import { DatePickerField } from '../../components/DatePickerField';
import type { ProgressPhoto } from '../../lib/lifts';
import { deleteProgressPhotoCloud } from '../../lib/progressSync';

const LB = 2.20462;
const fmt = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };

export default function ProgressPhotos() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C6 #6)
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { progressPhotos, setProgressPhotos, weights } = useBodyLogs();
  const { unitSystem } = usePrefs();
  const imp = unitSystem === 'imperial';
  const photos = [...progressPhotos].sort((a, b) => a.date.localeCompare(b.date)); // oldest first: a time-lapse runs forward
  const [idx, setIdx] = useState(Math.max(0, photos.length - 1));
  const [playing, setPlaying] = useState(false);
  const [full, setFull] = useState<number | null>(null);
  const list = useRef<FlatList<ProgressPhoto>>(null);
  const W = width - 32, H = W * 1.25;

  const go = (i: number, animated = true) => {
    const k = Math.max(0, Math.min(photos.length - 1, i));
    setIdx(k);
    list.current?.scrollToIndex({ index: k, animated });
  };
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setIdx((i) => {
      const n = i + 1 >= photos.length ? 0 : i + 1;
      list.current?.scrollToIndex({ index: n, animated: false });
      if (n === photos.length - 1) setPlaying(false);
      return n;
    }), 650);
    return () => clearInterval(t);
  }, [playing, photos.length]);

  const add = async (src: 'camera' | 'library') => {
    haptic('light');
    const last = weights.length ? weights[weights.length - 1].kg : null;
    const today = localDateStr();
    const got = await pickProgressPhoto(setProgressPhotos, today, (d) => (d === today ? last : weightOnDay(weights, d)), src);
    if (!got) return;
    jumpToEnd.current = true;
    if (!got.dated) setAsk({ id: got.id, date: got.date });
  };
  // A library photo with no date in it: ask when it was taken (C6 #13).
  const [ask, setAsk] = useState<{ id: string; date: string } | null>(null);
  // A new photo lands at the end: jump there once the list has it.
  const jumpToEnd = useRef(false);
  useEffect(() => {
    if (!jumpToEnd.current || !photos.length) return;
    jumpToEnd.current = false;
    setIdx(photos.length - 1);
    requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
  }, [photos.length]);
  // One tap, then Undo for 5 s (Fernando 11-18, "1-B"). The image file is only deleted once
  // the Undo window closes, so Undo can bring the photo back. Same for its cloud copy.
  const remove = (p: ProgressPhoto) => {
    const at = progressPhotos.findIndex((x) => x.id === p.id);
    setProgressPhotos((prev) => prev.filter((x) => x.id !== p.id));
    setFull(null);
    setIdx((i) => Math.max(0, Math.min(i, photos.length - 2)));
    haptic('light');
    undoable({
      label: 'Photo deleted',
      restore: () => setProgressPhotos((prev) => (prev.some((x) => x.id === p.id) ? prev : at >= 0 && at <= prev.length ? [...prev.slice(0, at), p, ...prev.slice(at)] : [...prev, p])),
      commit: () => {
        if (p.dataUrl.startsWith('file://')) FileSystem.deleteAsync(p.dataUrl, { idempotent: true }).catch(() => {});
        // Gone from the cloud too, or the next pull brings it back (11-19).
        void deleteProgressPhotoCloud(p);
      },
    });
  };
  const cur = photos[idx];
  const first = photos[0];
  const wdelta = cur?.weightKg != null && first?.weightKg != null ? cur.weightKg - first.weightKg : null;

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the carousel.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, gap: SPACE.xs }}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: SPACE.xs }} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>‹ Progress</Text>
        </Pressable>
        <Text style={{ color: colors.ink, fontFamily: fonts.extrabold, fontSize: SIZE.xxl, letterSpacing: -0.5 }}>Photos</Text>
        <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.sm }}>Same spot, same light, once a week. Private: only you can see them.</Text>
      </View>

      {photos.length === 0 ? (
        <View style={[st.empty, { borderColor: colors.border, backgroundColor: colors.card, width: W, height: H * 0.6 }]}>
          <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.md }}>No photos yet</Text>
          <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.sm, textAlign: 'center', marginTop: SPACE.sm, paddingHorizontal: 30 /* own geometry: above the scale */ }}>Your first one starts the time-lapse. In 4 weeks you will be glad you took it.</Text>
        </View>
      ) : (
        <>
          <FlatList
            ref={list}
            data={photos}
            keyExtractor={(p) => p.id}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={idx}
            // Full-size photos: keep only the neighbours decoded, not ~20 (C6 #34).
            windowSize={3}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setIdx(Math.round(e.nativeEvent.contentOffset.x / width))}
            style={{ flexGrow: 0, marginTop: SPACE.lg }}
            renderItem={({ item, index }) => (
              <Pressable onPress={() => setFull(index)} feel="none" style={{ width, paddingHorizontal: 16 }}>
                <SignedImage path={item.dataUrl} style={{ width: W, height: H, borderRadius: RADIUS.lg, backgroundColor: colors.card }} contentFit="cover" />
              </Pressable>
            )}
          />
          <View style={st.meta}>
            <View style={{ flexShrink: 1 }}>
              <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: SIZE.md }}>{cur ? fmt(cur.date) : ''}</Text>
              <Text style={{ color: colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.xs }}>
                {idx + 1} of {photos.length}
                {cur?.weightKg != null ? ` · ${(imp ? cur.weightKg * LB : cur.weightKg).toFixed(1)} ${imp ? 'lb' : 'kg'}` : ''}
                {wdelta != null && idx > 0 ? ` · ${wdelta <= 0 ? '−' : '+'}${Math.abs(imp ? wdelta * LB : wdelta).toFixed(1)} since first` : ''}
              </Text>
            </View>
            {photos.length > 1 && (
              <Pressable onPress={() => { haptic('light'); if (!playing && idx === photos.length - 1) go(0, false); setPlaying((p) => !p); }} style={[st.play, { backgroundColor: playing ? colors.cardHi : colors.em }]} accessibilityLabel={playing ? 'Pause time-lapse' : 'Play time-lapse'}>
                <Text style={{ color: playing ? colors.text : onAccent, fontFamily: fonts.bold, fontSize: SIZE.sm }}>{playing ? 'Pause' : 'Play'}</Text>
              </Pressable>
            )}
          </View>
          {photos.length > 1 && (
            <View style={st.strip}>
              {photos.map((p, i) => (
                // A 44 px tall target around the 4 px bar; the strip's margins absorb the extra so nothing moves (C6 #29).
                <Pressable key={p.id} onPress={() => { setPlaying(false); go(i); }} feel="none" accessibilityLabel={`Photo ${i + 1} of ${photos.length}`} style={{ flex: 1, height: 44, justifyContent: 'center' }}>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: i <= idx ? colors.em : colors.sub }} />
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}

      <View style={{ flexDirection: 'row', gap: SPACE.md, paddingHorizontal: SPACE.lg, marginTop: SPACE.lg }}>
        {(['camera', 'library'] as const).map((src) => (
          <Pressable key={src} onPress={() => add(src)} style={[st.btn, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{src === 'camera' ? 'Take photo' : 'From library'}</Text>
          </Pressable>
        ))}
      </View>
      <KeepsFlame style={{ marginTop: SPACE.sm }} />

      {ask && (
        <PSheet title="When was this taken?" sub="This photo has no date in it. Pick the day so it sits in the right place in your time-lapse." onClose={() => setAsk(null)}>
          <View style={{ marginTop: SPACE.lg }}>
            <DatePickerField value={ask.date} onChange={(d) => setAsk({ ...ask, date: d })} />
          </View>
          <Pressable onPress={() => { haptic('success'); redateProgressPhoto(setProgressPhotos, ask.id, ask.date, weightOnDay(weights, ask.date)); setAsk(null); }} style={[st.save, { backgroundColor: colors.em }]}>
            <Text style={{ color: onAccent, fontFamily: fonts.extrabold, fontWeight: '800', fontSize: SIZE.md }}>Save date</Text>
          </Pressable>
        </PSheet>
      )}

      {full != null && (
      <Modal visible transparent={false} animationType="fade" onRequestClose={() => setFull(null)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <FlatList
            data={photos}
            keyExtractor={(p) => p.id}
            horizontal
            pagingEnabled
            initialScrollIndex={full ?? 0}
            windowSize={3}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setFull(Math.round(e.nativeEvent.contentOffset.x / width))}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => <SignedImage path={item.dataUrl} style={{ width, height: '100%' }} contentFit="contain" />}
          />
          <SafeAreaView style={st.fullBar} edges={['top']}>
            <Pressable onPress={() => setFull(null)} hitSlop={10} style={st.fullBtn}><Text style={st.fullTxt}>Close</Text></Pressable>
            <Text style={[st.fullTxt, { opacity: 0.8 }]}>{full != null && photos[full] ? fmt(photos[full].date) : ''}</Text>
            <Pressable onPress={() => full != null && photos[full] && remove(photos[full])} hitSlop={10} style={st.fullBtn}><Text style={[st.fullTxt, { color: colors.red }]}>Delete</Text></Pressable>
          </SafeAreaView>
        </View>
      </Modal>
      )}
    </SafeAreaView>
    </View>
  );
}

const st = StyleSheet.create({
  empty: { alignSelf: 'center', marginTop: SPACE.lg, borderWidth: 1, borderStyle: 'dashed', borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg, marginTop: SPACE.md, zIndex: 1 },
  play: { borderRadius: RADIUS.pill, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm },
  // own geometry: 44 px targets, the bar stays where it was. The meta row sits above (zIndex) so Play keeps its taps.
  strip: { flexDirection: 'row', gap: 3 /* own geometry: the photo strip's tile gap */, paddingHorizontal: SPACE.lg, marginTop: SPACE.md - 20, marginBottom: -20 /* own geometry: the strip overlaps the photo by 20 */ },
  save: { marginTop: SPACE.lg, height: 50, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  btn: { flex: 1, height: 46, borderWidth: 1, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  fullBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm },
  fullBtn: { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: RADIUS.pill, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm },
  fullTxt: { color: DARK_PALETTE.ink, // over the photo: dark on every look
    fontFamily: fonts.semibold, fontSize: SIZE.sm },
});
