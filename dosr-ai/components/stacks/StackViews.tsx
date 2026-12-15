// Stacks page pieces (11-08 rework, lab round 4): the summary, the restock
// line, the stack card (cycle timeline, numbers, the week grid) and the
// template list. Report-style on purpose: one grid, hairlines instead of
// boxes in boxes, colour only where it means something (accent = logged,
// amber = needs you, white = today), numbers tabular. Read-only; every
// number comes from lib/stackStats.
import React, { useMemo } from 'react';
import { Text, View, type TextStyle } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { capColor } from '../VialGlyph';
import { useTheme } from '../../lib/ThemeContext';
import { useDepth } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { inkOn } from '../nutrition/kit';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { dosesLeft, type Vial } from '../../lib/vials';
import type { Protocol } from '../../lib/AppDataContext';
import type { Dose } from '../../lib/streak';
import type { ProtocolTemplate } from '../../lib/protocolTemplates';
import {
  cycleInfo,
  dateLabel,
  freqLabel,
  lastDose,
  lastSites,
  adherence,
  shortDay,
  weekCount,
  weekKeys,
  weekStates,
  type DayState,
} from '../../lib/stackStats';

const PAD = SPACE.lg;
const CELL = 16;
const CELL_GAP = 5;
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const NUM: TextStyle = { fontVariant: ['tabular-nums'] };

/** The four stack colours, in list order (unchanged from the old card). */
export function stackColor(i: number, colors: ReturnType<typeof useTheme>['colors']): string {
  return [colors.em, colors.violet, colors.cyan, colors.amber][i % 4];
}

const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}`);

/** "9:12 PM" from a stored "21:12"; '' when there's no time. */
function clock(t?: string): string {
  if (!t) return '';
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return '';
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

// ── A stat cell: kicker label over one value. Every cell in a row uses the
// same value size and line height, so the row never sags.
function Stat({
  label,
  value,
  unit,
  sub,
  subColor,
  size,
  first,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  subColor?: string;
  size: number;
  first?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 0, paddingVertical: SPACE.md, paddingLeft: first ? PAD : SPACE.md, paddingRight: SPACE.sm, gap: SPACE.xs, borderLeftWidth: first ? 0 : 1, borderLeftColor: colors.border }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.kicker, color: colors.mutedHi }}>
        {label}
      </Text>
      <Text
        maxFontSizeMultiplier={TEXT_SCALE_CAP}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{ ...NUM, fontSize: size, lineHeight: size + 4, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.4 }}
      >
        {value}
        {unit ? <Text style={{ fontSize: size * 0.6, color: colors.muted, letterSpacing: 0 }}>{unit}</Text> : null}
      </Text>
      {sub ? (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.caption, color: subColor ?? colors.mutedHi }}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

// ── Summary: on schedule (28 days), this week, what's next ──────────────────
export function StacksSummary({ protocols, doses, next }: { protocols: Protocol[]; doses: Dose[]; next: { day: string; compound: string } | null }) {
  const { colors } = useTheme();
  const depth = useDepth();
  const today = localDateStr();
  const week = useMemo(
    () => protocols.reduce((a, p) => {
      const w = weekCount(p, doses, today);
      return { logged: a.logged + w.logged, due: a.due + w.due };
    }, { logged: 0, due: 0 }),
    [protocols, doses, today],
  );
  const sched = useMemo(() => adherence(protocols, doses, today), [protocols, doses, today]);
  return (
    <View style={[{ flexDirection: 'row', borderWidth: 1, borderRadius: RADIUS.lg }, depth.card]}>
      <Stat first label="Adherence" value={pct(sched)} unit={sched == null ? undefined : '%'} sub="Last 28 days" size={SIZE.xl} />
      <Stat label="This week" value={`${week.logged}`} unit={`/${week.due}`} sub="Doses logged" size={SIZE.xl} />
      <Stat
        label="Next"
        value={next ? shortDay(next.day, today) : '—'}
        sub={next ? next.compound : 'Nothing due'}
        subColor={next ? colors.em : undefined}
        size={SIZE.xl}
      />
    </View>
  );
}

// ── Restock: one quiet line per compound whose vial runs low ────────────────
export function RestockLine({ item, onPress }: { item: { compound: string; left: number; out: string | null; status: 'amber' | 'red' }; onPress: () => void }) {
  const { colors } = useTheme();
  const tone = item.status === 'red' ? colors.red : colors.amber;
  const msg =
    item.left === 0
      ? 'vial empty'
      : `${item.left} dose${item.left === 1 ? '' : 's'} left${item.out ? `, runs out ${shortDay(item.out)}` : ''}`;
  return (
    <Pressable
      onPress={onPress}
      feel="dim"
      accessibilityRole="button"
      accessibilityLabel={`${item.compound}: ${msg}. Open My vials`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.md,
        paddingVertical: SPACE.md,
        paddingHorizontal: SPACE.lg,
        borderRadius: RADIUS.md,
        borderWidth: 1,
        borderColor: item.status === 'red' ? colors.redLine : colors.amberLine,
        backgroundColor: item.status === 'red' ? colors.redDim : colors.amberDim,
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ flex: 1, fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.regular, color: colors.text }}>
        <Text style={{ fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{item.compound}</Text> · {msg}
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: tone }}>
        Vials
      </Text>
      <Icon name="chevR" size={11} color={tone} />
    </Pressable>
  );
}

// ── Section label row: kicker left, a quiet count right ─────────────────────
export function SectionRow({ label, count }: { label: string; count?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 2, marginTop: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>{label}</Text>
      {count ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>{count}</Text> : null}
    </View>
  );
}

// ── One day of the week grid. Same 16 px rounded square for every state, so
// the row reads as one even strip; only the fill/outline changes.
function DayCell({ state, color, today }: { state: DayState; color: string; today: boolean }) {
  const { colors } = useTheme();
  const base = { width: CELL, height: CELL, borderRadius: 5, alignItems: 'center' as const, justifyContent: 'center' as const };
  switch (state) {
    case 'logged':
      return (
        <View style={[base, { backgroundColor: color }]}>
          <Icon name="check" size={10} color={inkOn(color)} strokeWidth={3.2} />
        </View>
      );
    case 'missed':
      return <View style={[base, { backgroundColor: colors.amberDim, borderWidth: 1.5, borderColor: colors.amber }]} />;
    case 'due':
      return <View style={[base, { borderWidth: 1.5, borderColor: colors.white }]} />;
    case 'upcoming':
      return <View style={[base, { borderWidth: 1.5, borderColor: colors.borderHi }]} />;
    default:
      // Not a dose day: a faint slot, a shade lighter than the row so it reads as empty, not as a hole.
      return <View style={[base, { backgroundColor: today ? colors.sub : colors.card }]} />;
  }
}

function WeekHeader() {
  const { colors } = useTheme();
  const todayIdx = weekKeys().indexOf(localDateStr());
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, paddingTop: SPACE.md, paddingBottom: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.muted, flex: 1 }}>This week</Text>
      <View style={{ flexDirection: 'row', gap: CELL_GAP }}>
        {DAY_LETTERS.map((l, i) => ( // index key: static list (weekday letters)
          <Text
            key={i}
            maxFontSizeMultiplier={1}
            style={{ width: CELL, textAlign: 'center', fontSize: SIZE.xs, fontFamily: fonts.bold, fontWeight: '700', color: i === todayIdx ? colors.white : colors.muted }}
          >
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

// ── The stack card ───────────────────────────────────────────────────────────
export function StackCard({
  protocol,
  color,
  doses,
  vials,
  low,
  onOpen,
  onMenu,
  onCycle,
  onCompound,
}: {
  protocol: Protocol;
  color: string;
  doses: Dose[];
  vials: Vial[];
  /** Compounds the page's restock line is warning about (same runway maths). */
  low: { compound: string; status: 'amber' | 'red' }[];
  onOpen: () => void;
  onMenu: () => void;
  onCycle: () => void;
  /** Opens that compound's Library page; left out (or undefined for a name) = the row isn't tappable. */
  onCompound?: (compound: string) => (() => void) | undefined;
}) {
  const { colors } = useTheme();
  const depth = useDepth();
  const today = localDateStr();

  const cyc = useMemo(() => cycleInfo(protocol, today), [protocol, today]);
  const week = useMemo(() => weekCount(protocol, doses, today), [protocol, doses, today]);
  const sched = useMemo(() => adherence([protocol], doses, today), [protocol, doses, today]);
  const last = useMemo(() => lastDose(protocol, doses), [protocol, doses]);
  const sites = useMemo(() => lastSites(protocol, doses), [protocol, doses]);
  const rows = useMemo(
    () => (protocol.items || []).map((it) => ({ it, states: weekStates(protocol, it.compound, doses, today) })),
    [protocol, doses, today],
  );
  const todayIdx = weekKeys(today).indexOf(today);

  const since = protocol.startDate ? dateLabel(protocol.startDate) : null;
  const meta = cyc
    ? `${cyc.weeks}-week cycle · ${dateLabel(cyc.start)} – ${dateLabel(cyc.end)}`
    : `Ongoing${since ? ` · since ${since}` : ''}`;
  const lastLabel = last ? shortDay(localDateStr(parseLocalDate(last.date)), today) : '—';
  const lastTime = last ? clock(last.time) : '';

  return (
    <View style={[{ borderWidth: 1, borderRadius: RADIUS.lg, overflow: 'hidden' }, depth.card]}>
      {/* Head: the whole top is the "open" target; ⋯ holds the rest */}
      <Pressable onPress={onOpen} feel="dim" accessibilityRole="button" accessibilityLabel={`Edit ${protocol.name}`}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingTop: SPACE.lg, paddingLeft: PAD, paddingRight: SPACE.sm }}>
          <View style={{ flex: 1, minWidth: 0, gap: SPACE.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color }} />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flexShrink: 1, fontSize: SIZE.lg, lineHeight: 22, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.35 }}>
                {protocol.name}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.rowSub, color: colors.mutedHi, paddingLeft: 16 }}>
              {meta}
            </Text>
          </View>
          <Pressable
            onPress={onMenu}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`More for ${protocol.name}`}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginTop: -6 /* own geometry: lifts the 36 px menu target onto the title line */ }}
          >
            <Icon name="moreH" size={18} color={colors.mutedHi} />
          </Pressable>
        </View>
      </Pressable>

      {/* Cycle: a timeline with a tick per week, or a quiet prompt to set one */}
      {cyc ? (
        <Pressable onPress={onCycle} feel="dim" accessibilityRole="button" accessibilityLabel="Edit cycle" style={{ paddingHorizontal: PAD, paddingTop: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...NUM, fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>
              {cyc.done ? 'Cycle complete' : `Week ${cyc.week}`}
              {!cyc.done && <Text style={{ fontFamily: fonts.medium, fontWeight: '500', color: colors.mutedHi }}> of {cyc.weeks}</Text>}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, ...NUM, color: colors.mutedHi }}>
              {cyc.done ? `Ended ${dateLabel(cyc.end)}` : `${cyc.daysLeft} day${cyc.daysLeft === 1 ? '' : 's'} left`}
            </Text>
          </View>
          <View style={{ height: 14, justifyContent: 'center' }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.cardHi, overflow: 'hidden' }}>
              <View style={{ width: `${cyc.progress * 100}%`, height: '100%', backgroundColor: color, borderRadius: 2 }} />
            </View>
            {Array.from({ length: Math.max(0, cyc.weeks - 1) }, (_, i) => ( // index key: static list (week ticks)
              <View key={i} style={{ position: 'absolute', left: `${((i + 1) / cyc.weeks) * 100}%`, top: 3, width: 1, height: 8, backgroundColor: colors.borderHi }} />
            ))}
            {!cyc.done && (
              <View style={{ position: 'absolute', left: `${cyc.progress * 100}%`, marginLeft: -1, top: 0, width: 2, height: 14, borderRadius: 1, backgroundColor: colors.white }} />
            )}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>{dateLabel(cyc.start)}</Text>
            {cyc.offFrom && (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>Off weeks from {dateLabel(cyc.offFrom)}</Text>
            )}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>{dateLabel(cyc.end)}</Text>
          </View>
        </Pressable>
      ) : (
        <Pressable
          onPress={onCycle}
          feel="dim"
          accessibilityRole="button"
          accessibilityLabel="Set a cycle length"
          style={{ marginHorizontal: PAD, marginVertical: SPACE.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>Not tracked as a cycle</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: colors.text }}>Set a length</Text>
            <Icon name="chevR" size={11} color={colors.text} />
          </View>
        </Pressable>
      )}

      {/* Numbers */}
      {/* own geometry: three stat cells share the row, so their 16 px values stay */}
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border }}>
        <Stat first label="Adherence" value={pct(sched)} unit={sched == null ? undefined : '%'} sub="28 days" size={16} />
        <Stat label="This week" value={`${week.logged}`} unit={`/${week.due}`} sub="logged" size={16} />
        <Stat label="Last dose" value={lastLabel} sub={lastTime || (last ? 'No time' : 'None yet')} size={16} />
      </View>

      {/* The week, one row per compound */}
      {rows.length > 0 && (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
          <WeekHeader />
          {rows.map(({ it, states }, j) => {
            const left = dosesLeft(vials, it.compound);
            const hasVial = vials.some((v) => v.compound.toLowerCase().trim() === it.compound.toLowerCase().trim());
            const warn = low.find((l) => l.compound.toLowerCase().trim() === it.compound.toLowerCase().trim());
            const open = onCompound?.(it.compound);
            return (
              <Pressable
                key={`${it.compound}-${j}`}
                onPress={open}
                disabled={!open}
                feel="dim"
                accessibilityRole={open ? 'button' : undefined}
                accessibilityLabel={open ? `Open ${it.compound}` : undefined}
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: PAD, paddingVertical: SPACE.md, borderTopWidth: 1, borderTopColor: colors.border }}
              >
                <View style={{ width: 3, height: 30, borderRadius: 2, backgroundColor: capColor(it.compound) }} />
                <View style={{ flex: 1, minWidth: 0, gap: SPACE.xs }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.white }}>
                    {it.compound}
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.rowSub, color: colors.mutedHi }}>
                    {freqLabel(it.freq)}
                    {hasVial ? (
                      <Text style={{ color: warn ? (warn.status === 'red' ? colors.red : colors.amber) : colors.mutedHi }}>
                        {' · '}
                        {left === 0 ? 'vial empty' : `${left} left`}
                      </Text>
                    ) : null}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: CELL_GAP }}>
                  {states.map((s, i) => ( // index key: static list (seven day cells)
                    <DayCell key={i} state={s} color={color} today={i === todayIdx} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {sites.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm, paddingHorizontal: PAD, paddingVertical: SPACE.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.muted }}>Last sites</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ flex: 1, fontSize: SIZE.sm, lineHeight: 16, fontFamily: fonts.regular, color: colors.text }}>
            {sites.join(', ')}
          </Text>
        </View>
      )}
    </View>
  );
}

// ── Templates: one card, a plain row each ───────────────────────────────────
export function TemplateRow({ t, first, onPress }: { t: ProtocolTemplate; first?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const n = t.items.length;
  return (
    <Pressable
      onPress={onPress}
      feel="dim"
      accessibilityRole="button"
      accessibilityLabel={`Template: ${t.name}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ ...TYPE.rowTitle, fontSize: SIZE.sm, color: colors.white }}>{t.name}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ fontSize: SIZE.xs, lineHeight: 15, fontFamily: fonts.regular, color: colors.mutedHi }}>{t.desc}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>{t.weeks ? `${t.weeks} wk` : 'Ongoing'}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.muted }}>{n} compound{n === 1 ? '' : 's'}</Text>
      </View>
      <Icon name="chevR" size={13} color={colors.muted} />
    </Pressable>
  );
}

export function TemplateList({ templates, onPick }: { templates: ProtocolTemplate[]; onPick: (t: ProtocolTemplate) => void }) {
  const depth = useDepth();
  return (
    <View style={[{ borderWidth: 1, borderRadius: RADIUS.lg, overflow: 'hidden' }, depth.card]}>
      {templates.map((t, i) => (
        <TemplateRow key={t.id} t={t} first={i === 0} onPress={() => onPick(t)} />
      ))}
    </View>
  );
}
