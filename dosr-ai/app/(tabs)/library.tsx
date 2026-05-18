// Library tab — compound catalogue with search, category filter and a detail
// view. Ported from the web build's LibScreen + CompoundDetailView
// (App.jsx.txt:13259, 13052).
import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { LIBRARY, CATEGORIES, categoryMeta, type Compound } from '../../lib/compounds';
import { getCompoundDetail } from '../../lib/compoundDetails';
import { haptic } from '../../lib/haptics';
import { Icon } from '../../components/Icon';
import { GlossaryText } from '../../components/Glossary';

function riskColors(risk: string, colors: any) {
  if (risk === 'High') return { bg: colors.redDim, fg: colors.red, line: colors.redLine };
  if (risk === 'Medium') return { bg: colors.amberDim, fg: colors.amber, line: colors.amberLine };
  return { bg: colors.emDim, fg: colors.em, line: colors.emLine };
}

function DetailView({ compound, onBack }: { compound: Compound; onBack: () => void }) {
  const { colors } = useTheme();
  const { protocols, addProtocol, updateProtocol } = useAppData();
  const [pickerOpen, setPickerOpen] = useState(false);
  const meta = categoryMeta(compound.cat);
  const risk = riskColors(compound.risk, colors);
  const detail = getCompoundDetail(compound.name);

  const defaultDose = () => {
    const u = (compound.unit || '').toLowerCase();
    return u === 'mcg' ? '250mcg' : u === 'mg' ? '10mg' : u === 'iu' ? '2IU' : '100mg';
  };

  const addToStack = (stackId: number | 'new') => {
    haptic('medium');
    const item = { compound: compound.name, dose: defaultDose(), freq: 'Daily' };
    if (stackId === 'new') {
      addProtocol({ name: `Stack ${protocols.length + 1}`, items: [item], weeks: 8 });
    } else {
      const target = protocols.find((p) => p.id === stackId);
      if (target && !target.items.some((i) => i.compound === compound.name)) {
        updateProtocol(stackId, { items: [...target.items, item] });
      }
    }
    setPickerOpen(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }}>
        <Pressable onPress={onBack} style={[styles.backBtn, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
          <Text style={[styles.backText, { color: colors.text }]}>Back</Text>
        </Pressable>

        <View style={[styles.titleCard, { backgroundColor: colors.card, borderColor: `${meta.c}66` }]}>
          <View style={[styles.titleStripe, { backgroundColor: meta.c }]} />
          <Text style={[styles.catLabel, { color: meta.c }]}>{meta.l.toUpperCase()}</Text>
          <View style={styles.titleRow}>
            <Text style={[styles.compoundTitle, { color: colors.white }]}>{compound.name}</Text>
            <View style={[styles.riskPill, { backgroundColor: risk.bg, borderColor: risk.line }]}>
              <Text style={[styles.riskText, { color: risk.fg }]}>{compound.risk}</Text>
            </View>
          </View>
          <Text style={[styles.titleMeta, { color: colors.mutedHi }]}>
            {compound.cls} · t½ {compound.hl} · {compound.unit}
          </Text>
        </View>

        <Text style={[styles.desc, { color: colors.text }]}>{compound.desc}</Text>

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[
            { l: 'Category', v: meta.l },
            { l: 'Half-life', v: compound.hl },
            { l: 'Route', v: compound.route },
          ].map((m) => (
            <View key={m.l} style={[styles.metaTile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.metaTileLabel, { color: colors.mutedHi }]}>{m.l.toUpperCase()}</Text>
              <Text style={[styles.metaTileVal, { color: colors.white }]}>{m.v}</Text>
            </View>
          ))}
        </View>

        <Pressable onPress={() => setPickerOpen(true)} style={[styles.addBtn, { backgroundColor: colors.em }]}>
          <Icon name="plus" size={14} color="#000" strokeWidth={2.6} />
          <Text style={styles.addBtnText}>Add to stack</Text>
        </Pressable>

        <Text style={[styles.sectionHead, { color: meta.c }]}>MECHANISM</Text>
        <Text style={[styles.mechText, { color: colors.text }]}>
          <GlossaryText>{detail?.mechanism ?? compound.mech}</GlossaryText>
        </Text>

        <Text style={[styles.sectionHead, { color: meta.c }]}>TYPICAL DOSING</Text>
        <Text style={[styles.mechText, { color: colors.text }]}>
          <GlossaryText>
            {detail?.dosing ??
              'Dosing not catalogued for this compound — refer to research literature and a qualified clinician.'}
          </GlossaryText>
        </Text>

        {detail && detail.benefits.length > 0 && (
          <>
            <Text style={[styles.sectionHead, { color: meta.c }]}>BENEFITS</Text>
            {detail.benefits.map((b, i) => (
              <View key={i} style={styles.bulletRow}>
                <View style={[styles.bulletDot, { backgroundColor: colors.em }]} />
                <Text style={[styles.bulletText, { color: colors.text }]}>{b}</Text>
              </View>
            ))}
          </>
        )}

        {detail && detail.sideEffects.length > 0 && (
          <>
            <Text style={[styles.sectionHead, { color: meta.c }]}>SIDE EFFECTS</Text>
            {detail.sideEffects.map((s, i) => (
              <View key={i} style={styles.bulletRow}>
                <View style={[styles.bulletDot, { backgroundColor: colors.amber }]} />
                <Text style={[styles.bulletText, { color: colors.text }]}>{s}</Text>
              </View>
            ))}
          </>
        )}

        {detail && detail.studies.length > 0 && (
          <>
            <Text style={[styles.sectionHead, { color: meta.c }]}>STUDIES</Text>
            {detail.studies.map((st, i) => (
              <View key={i} style={[styles.studyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.studyMeta, { color: colors.em }]}>
                  {st.year} · {st.journal}
                </Text>
                <Text style={[styles.studyText, { color: colors.text }]}>{st.finding}</Text>
              </View>
            ))}
          </>
        )}

        <View style={[styles.warnBox, { borderColor: colors.amberLine }]}>
          <Icon name="warn" size={12} color={colors.amber} strokeWidth={2} />
          <Text style={[styles.warnText, { color: colors.amber }]}>
            Not medical advice. Dosing information is observational — talk to a qualified clinician
            before starting anything.
          </Text>
        </View>
      </ScrollView>

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPickerOpen(false)}>
          <View style={[styles.pickerCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.pickerTitle, { color: colors.white }]}>Add to which stack?</Text>
            {protocols.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => addToStack(p.id)}
                style={[styles.pickerRow, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.pickerRowText, { color: colors.text }]}>{p.name}</Text>
                <Icon name="chevR" size={14} color={colors.mutedHi} />
              </Pressable>
            ))}
            <Pressable
              onPress={() => addToStack('new')}
              style={[styles.pickerRow, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
            >
              <Text style={[styles.pickerRowText, { color: colors.em }]}>+ New stack</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

export default function LibraryScreen() {
  const { colors } = useTheme();
  const { customCompounds } = useAppData();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [selected, setSelected] = useState<Compound | null>(null);

  const all = useMemo<Compound[]>(
    () => [...LIBRARY, ...(customCompounds as unknown as Compound[])],
    [customCompounds],
  );
  const list = useMemo(() => {
    const q = query.toLowerCase();
    return all.filter((p) => {
      const matchCat = cat === 'all' || p.cat === cat || (cat === 'custom' && p.custom);
      const matchQ = !q || p.name.toLowerCase().includes(q) || p.cls.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [all, query, cat]);

  const chips = [
    { id: 'all', l: 'All' },
    ...CATEGORIES.map((c) => ({ id: c.id, l: c.l })),
    ...(customCompounds.length ? [{ id: 'custom', l: 'Custom' }] : []),
  ];

  if (selected) return <DetailView compound={selected} onBack={() => setSelected(null)} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ padding: 16, gap: 12 }}>
        <View>
          <Text style={[styles.kicker, { color: colors.mutedHi }]}>REFERENCE</Text>
          <Text style={[styles.screenTitle, { color: colors.white }]}>Library</Text>
        </View>
        <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Icon name="search" size={15} color={colors.mutedHi} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search 120+ compounds…"
            placeholderTextColor={colors.muted}
            style={{ flex: 1, color: colors.white, fontSize: 14, paddingVertical: 10 }}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {chips.map((c) => {
            const active = c.id === cat;
            return (
              <Pressable
                key={c.id}
                onPress={() => {
                  haptic('light');
                  setCat(c.id);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.emDim : colors.card,
                    borderColor: active ? colors.emLine : colors.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? colors.em : colors.mutedHi }]}>{c.l}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <FlatList
        data={list}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120, gap: 6 }}
        renderItem={({ item }) => {
          const meta = categoryMeta(item.cat);
          return (
            <Pressable
              onPress={() => {
                haptic('light');
                setSelected(item);
              }}
              style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={[styles.rowDot, { backgroundColor: item.custom ? colors.violet : meta.c }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowName, { color: colors.white }]}>{item.name}</Text>
                <Text style={[styles.rowMeta, { color: colors.mutedHi }]}>
                  {meta.l} · {item.cls} · t½ {item.hl}
                </Text>
              </View>
              <Icon name="chevR" size={14} color={colors.mutedHi} />
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.muted }]}>No compounds match your search.</Text>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2 },
  screenTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.8, marginTop: 3 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7 },
  chipText: { fontSize: 11.5, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 11 },
  rowDot: { width: 7, height: 7, borderRadius: 4 },
  rowName: { fontSize: 13.5, fontWeight: '700' },
  rowMeta: { fontSize: 11, marginTop: 1 },
  empty: { textAlign: 'center', fontSize: 13, padding: 40 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 11 },
  backText: { fontSize: 12, fontWeight: '700' },
  titleCard: { borderWidth: 1, borderRadius: 14, padding: 16, overflow: 'hidden' },
  titleStripe: { position: 'absolute', left: 0, top: 14, bottom: 14, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  catLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  compoundTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  riskPill: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 7, paddingVertical: 3 },
  riskText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  titleMeta: { fontSize: 11, marginTop: 4 },
  desc: { fontSize: 13, lineHeight: 21 },
  metaTile: { flex: 1, borderWidth: 1, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 9 },
  metaTileLabel: { fontSize: 8.5, fontWeight: '700', letterSpacing: 0.6 },
  metaTileVal: { fontSize: 11, fontWeight: '700', marginTop: 3 },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11, paddingVertical: 12 },
  addBtnText: { color: '#000', fontSize: 13, fontWeight: '800' },
  sectionHead: { fontSize: 9.5, fontWeight: '700', letterSpacing: 1.2, marginTop: 4 },
  mechText: { fontSize: 12.5, lineHeight: 20 },
  bulletRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  bulletDot: { width: 5, height: 5, borderRadius: 3, marginTop: 7 },
  bulletText: { flex: 1, fontSize: 12.5, lineHeight: 19 },
  studyCard: { borderWidth: 1, borderRadius: 10, padding: 11, gap: 3 },
  studyMeta: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  studyText: { fontSize: 12, lineHeight: 18 },
  warnBox: { flexDirection: 'row', gap: 7, borderWidth: 1, borderRadius: 8, padding: 9, alignItems: 'flex-start' },
  warnText: { flex: 1, fontSize: 10.5, fontWeight: '600', lineHeight: 15 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 28 },
  pickerCard: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  pickerTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, paddingVertical: 12 },
  pickerRowText: { fontSize: 13, fontWeight: '700' },
});
