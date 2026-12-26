// The top of the Compounds page (D13, his pick C1 in the compounds-v1 lab): Stacks became Compounds,
// the Ace's home. The A card opened up (the K card opens Lifts the same way): today's doses done over
// due, the next dose leading with its spot and its vial. Then every compound tracked, one row each
// (one compound or a whole stack, same list), then the last five pins with the spot named.
// "All pins" opens the Pins page (the map over every pin). No fill bars, no glow, mono numerals.
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Pip } from '../home/TodayHand';
import { useNextSite } from '../home/useNextSite';
import { VialGlyph } from '../VialGlyph';
import { A, BOLD, useKit } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { useDoses, useStack } from '../../lib/AppDataContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';
import { getScheduledToday } from '../../lib/streak';
import { freqLabel } from '../../lib/stackStats';
import { nextVial, type Vial } from '../../lib/vials';
import { INJECTION_SITES, takesSpot } from '../../lib/sites';
import { LIBRARY } from '../../lib/compounds';
import { goTab } from '../../lib/navigation';
import { agoLabel } from '../../lib/liftStats';
import { localDateStr, parseLocalDate } from '../../lib/dates';

/** The A rank and its pip, in a corner (turned in the far one): the same drawing as the K card's. */
function Corner({ color, turned }: { color: string; turned?: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', ...(turned ? { right: SPACE.lg, bottom: SPACE.lg, transform: [{ rotate: '180deg' }] } : { left: SPACE.lg, top: SPACE.lg }) }}>
      <Text style={{ fontSize: SIZE.xxl, lineHeight: 30, fontFamily: fonts.extrabold, color }}>A</Text>
      <Pip k="dose" size={14} filled color={color} />
    </View>
  );
}

/** A section label: the accent dash, the kicker, an optional link on the right (44pt tall). */
function Label({ text, right, onRight, colors }: { text: string; right?: string; onRight?: () => void; colors: ReturnType<typeof useTheme>['colors'] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.sm, minHeight: 44 }}>
      <View style={{ width: 14, height: 1, backgroundColor: colors.em }} />
      <Text style={{ ...TYPE.kicker, color: colors.mutedHi, flex: 1 }}>{text}</Text>
      {!!right && (
        <Pressable onPress={onRight} hitSlop={8} accessibilityRole="button" accessibilityLabel={right} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>{right} ›</Text>
        </Pressable>
      )}
    </View>
  );
}


const dayWord = (d: string, today: string) => {
  const a = agoLabel(d, today);
  if (a === 'today' || a === 'yesterday') return a[0].toUpperCase() + a.slice(1);
  return parseLocalDate(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};

export function CompoundsTop({ next, vials }: { next: { day: string; compound: string } | null; vials: Vial[] }) {
  const router = useRouter();
  const kit = useKit();
  const { colors, accentKey } = useTheme();
  const dose = partColors(accentKey).dose;
  const { doses } = useDoses();
  const { protocols, customCompounds } = useStack();
  const today = localDateStr();

  // The hero: the same count as the A card on Home (scheduled today, done when logged as often as due).
  const scheduled = useMemo(() => getScheduledToday(protocols, doses), [protocols, doses]);
  const doneN = useMemo(
    () => scheduled.filter((s) => doses.filter((d) => d.date === today && d.peptide.toLowerCase() === s.compound.toLowerCase()).length >= (s.perDay ?? 1)).length,
    [scheduled, doses, today],
  );
  // As Home's A card: nothing due but a dose logged today reads 1/1, and a stack with no schedule isn't resting unless another dose is coming (E1).
  const loose = scheduled.length === 0 && doses.some((d) => d.date === today);
  const allDone = loose || (scheduled.length > 0 && doneN >= scheduled.length);
  const n = loose ? 1 : doneN;
  const goal = loose ? 1 : scheduled.length;
  const noSchedule = protocols.some((p) => p.items.some((it) => it.freq === ''));
  const kicker = allDone ? 'All done today' : scheduled.length ? 'Due today' : noSchedule && !next ? 'No schedule set' : 'Rest day';
  const when = next ? (next.day === today ? 'today' : parseLocalDate(next.day).toLocaleDateString(undefined, { weekday: 'short' })) : '';
  // The next compound's own route (as Home reads it); only SubQ and IM take a spot on the body.
  const route =
    ((next && [...LIBRARY, ...(customCompounds || [])].find((c) => c.name === next.compound)) as { route?: string } | undefined)?.route || 'SubQ';
  const { site: nextSite, statuses } = useNextSite(next?.compound, route);
  const site = takesSpot(route) ? nextSite : undefined;
  const rested = site ? statuses[site.id]?.daysAgo : null;
  const vial = next ? nextVial(vials, next.compound) : undefined;
  const left = vial ? vial.per - vial.taken : 0;

  // Every compound, wherever it lives; the stack name only when there's more than one stack.
  const items = useMemo(() => protocols.flatMap((p) => p.items.map((it) => ({ ...it, stack: p.name, key: `${p.id}-${it.compound}` }))), [protocols]);
  const many = protocols.length > 1;
  const sorted = useMemo(() => [...doses].sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '')), [doses]);
  const lastOf = (c: string) => sorted.find((d) => d.peptide.toLowerCase() === c.toLowerCase());
  const recent = sorted.slice(0, 5);
  const spotName = (id?: string) => (id ? INJECTION_SITES.find((s) => s.id === id)?.name : undefined);

  const card = { backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden' as const };

  return (
    <>
      <View
        accessible
        accessibilityLabel={`${kicker}. ${n} of ${goal} doses.${next ? ` Next ${next.compound} ${when}${site ? `, ${site.name}` : ''}.` : ''}${vial ? ` ${left} ${left === 1 ? 'dose' : 'doses'} left in the vial.` : ''}`}
        style={{ borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: dose, backgroundColor: kit.card, paddingVertical: SPACE.xl, paddingHorizontal: 44 /* own geometry: clears the corner indices */ }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', left: 7, top: 7, right: 7, bottom: 7, borderWidth: 1, borderColor: `${dose}4d`, borderRadius: RADIUS.md }} />
        <Corner color={dose} />
        <Corner color={dose} turned />
        <View style={{ alignItems: 'center', gap: SPACE.xs }}>
          <Text style={{ ...TYPE.kicker, color: dose }} numberOfLines={1}>{kicker}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.mono, fontSize: 56 /* own geometry: the card's hero numeral */, lineHeight: 64, color: kit.white, letterSpacing: -2 }}>
            {n}
            <Text style={{ fontSize: SIZE.xl, letterSpacing: 0, color: A.muted }}>/{goal}</Text>
          </Text>
          <Text style={{ ...TYPE.kicker, fontSize: SIZE.sm, letterSpacing: 1.6, color: dose }} numberOfLines={1}>
            {next ? `Dose · next ${next.compound} ${when}` : 'Dose'}
          </Text>
        </View>
        {next && (
          <>
            <View style={{ height: 1, backgroundColor: `${dose}40`, marginVertical: SPACE.lg }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
              {vial && <VialGlyph vial={vial} height={64} />}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: SIZE.lg, ...BOLD, color: kit.white }} numberOfLines={1}>{next.compound} · {when}</Text>
                {site && (
                  <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, color: A.muted }} numberOfLines={1}>
                    {site.name}
                    {rested != null ? ` · rested ${rested}d` : ''}
                  </Text>
                )}
                {vial && (
                  <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, color: A.muted }} numberOfLines={1}>
                    {left} {left === 1 ? 'dose' : 'doses'} left in the vial
                  </Text>
                )}
              </View>
            </View>
          </>
        )}
      </View>

      <Label colors={colors} text={`Your compounds · ${items.length}`} />
      <View style={card}>
        {items.map((it, i) => {
          const lp = lastOf(it.compound);
          return (
            <Pressable
              key={it.key}
              onPress={() => router.push({ pathname: '/more/compound', params: { name: it.compound } } as never)}
              accessibilityRole="button"
              accessibilityLabel={`${it.compound}, ${freqLabel(it.freq)}${lp ? `, last ${agoLabel(lp.date, today)}` : ', not logged yet'}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, minHeight: 60, borderBottomWidth: i === items.length - 1 ? 0 : 1, borderBottomColor: colors.sub }}
            >
              <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: dose }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.ink }} numberOfLines={1}>{it.compound}</Text>
                <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }} numberOfLines={1}>
                  {[it.dose, freqLabel(it.freq), many ? it.stack : null].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{lp ? `last ${agoLabel(lp.date, today)}` : 'not yet'}</Text>
              <Icon name="chevR" size={13} color={colors.muted} strokeWidth={2} />
            </Pressable>
          );
        })}
      </View>
      {/* Adds for real: Library is where a compound joins your list (one on its own, or into a stack). */}
      <Pressable onPress={() => goTab('/library')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Add a compound from the Library" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>+ Add a compound</Text>
      </Pressable>

      {recent.length > 0 && (
        <>
          <Label colors={colors} text="Recent pins" right="All pins" onRight={() => router.push('/more/history?tab=pins' as never)} />
          <View style={card}>
            {recent.map((d, i) => {
              const where = spotName(d.site);
              return (
                <View key={d.id}>
                  {(i === 0 || recent[i - 1].date !== d.date) && (
                    <Text style={{ ...TYPE.kicker, color: colors.muted, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md }}>{dayWord(d.date, today)}</Text>
                  )}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderBottomWidth: i === recent.length - 1 ? 0 : 1, borderBottomColor: colors.sub }}>
                    <Text style={{ width: 44 /* own geometry: the time column */, fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{d.time || '—'}</Text>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.ink }} numberOfLines={1}>
                        {d.peptide}
                        {d.amount ? <Text style={{ fontFamily: fonts.mono, color: colors.mutedHi }}>{`  ${d.amount}${d.unit ?? ''}`}</Text> : null}
                      </Text>
                      <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: where ? colors.text : colors.muted }} numberOfLines={1}>
                        {where ?? (takesSpot(d.route) ? `${d.route || 'SubQ'} · no spot saved` : d.route)}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      )}
    </>
  );
}
