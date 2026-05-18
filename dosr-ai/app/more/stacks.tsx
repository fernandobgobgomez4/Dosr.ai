// Stacks management — create, edit, reorder and delete protocol stacks and
// the compounds inside them. Ported from the web build's ProtocolsScreen
// (App.jsx.txt:13841).
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData, type Protocol, type ProtocolItem } from '../../lib/AppDataContext';
import { LIBRARY, type Compound } from '../../lib/compounds';
import { haptic } from '../../lib/haptics';
import { Card, EmptyState, PrimaryButton, ScreenScroll, SectionLabel } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ListSkeleton } from '../../components/Skeleton';

const FREQS = ['Daily', 'EOD', 'AM daily', 'PM daily', '2x daily', '2x weekly', '3x weekly', 'Weekly', 'As needed'];

// ── Compound picker ──────────────────────────────────────────────────────────
function CompoundPicker({ onPick, onClose }: { onPick: (c: Compound) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const { customCompounds } = useAppData();
  const [q, setQ] = useState('');
  const all = useMemo<Compound[]>(
    () => [...LIBRARY, ...(customCompounds as unknown as Compound[])],
    [customCompounds],
  );
  const list = useMemo(() => {
    const query = q.toLowerCase();
    return (query
      ? all.filter((c) => c.name.toLowerCase().includes(query) || c.cls.toLowerCase().includes(query))
      : all
    ).slice(0, 40);
  }, [q, all]);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <View style={[styles.searchBox, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <Icon name="search" size={14} color={colors.mutedHi} />
            <TextInput
              autoFocus
              value={q}
              onChangeText={setQ}
              placeholder="Search compounds…"
              placeholderTextColor={colors.muted}
              style={{ flex: 1, color: colors.white, fontSize: 14, paddingVertical: 10 }}
            />
          </View>
          <ScrollView style={{ maxHeight: 400 }} keyboardShouldPersistTaps="handled">
            {list.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => onPick(c)}
                style={[styles.pickRow, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.pickName, { color: colors.white }]}>{c.name}</Text>
                <Text style={[styles.pickMeta, { color: colors.mutedHi }]}>
                  {c.cls} · {c.unit}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ── Item dose/frequency editor ───────────────────────────────────────────────
function ItemEditor({
  item,
  onSave,
  onClose,
}: {
  item: ProtocolItem;
  onSave: (patch: { dose: string; freq: string }) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [dose, setDose] = useState(item.dose);
  const [freq, setFreq] = useState(typeof item.freq === 'string' ? item.freq : 'Daily');

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.centerBackdrop} onPress={onClose}>
        <Pressable
          style={[styles.editCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text style={[styles.editTitle, { color: colors.white }]}>{item.compound}</Text>
          <Text style={[styles.fieldLabel, { color: colors.mutedHi }]}>DOSE</Text>
          <TextInput
            value={dose}
            onChangeText={setDose}
            placeholder="250mcg"
            placeholderTextColor={colors.muted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }]}
          />
          <Text style={[styles.fieldLabel, { color: colors.mutedHi }]}>FREQUENCY</Text>
          <View style={styles.freqWrap}>
            {FREQS.map((f) => {
              const active = f === freq;
              return (
                <Pressable
                  key={f}
                  onPress={() => setFreq(f)}
                  style={[
                    styles.freqChip,
                    {
                      backgroundColor: active ? colors.emDim : colors.bg,
                      borderColor: active ? colors.emLine : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.freqText, { color: active ? colors.em : colors.mutedHi }]}>{f}</Text>
                </Pressable>
              );
            })}
          </View>
          <PrimaryButton
            label="Save"
            icon="check"
            onPress={() => {
              haptic('light');
              onSave({ dose: dose.trim() || item.dose, freq });
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ── Stack card ───────────────────────────────────────────────────────────────
function StackCard({ stack, index, total }: { stack: Protocol; index: number; total: number }) {
  const { colors } = useTheme();
  const { updateProtocol, removeProtocol, renameProtocol, duplicateProtocol, reorderProtocol } = useAppData();
  const [expanded, setExpanded] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(stack.name);

  const items = stack.items || [];

  const addItem = (c: Compound) => {
    const u = (c.unit || '').toLowerCase();
    const dose = u === 'mcg' ? '250mcg' : u === 'mg' ? '10mg' : u === 'iu' ? '2IU' : '100mg';
    updateProtocol(stack.id, { items: [...items, { compound: c.name, dose, freq: 'Daily' }] });
    setPickerOpen(false);
  };
  const removeItem = (i: number) => {
    haptic('soft');
    updateProtocol(stack.id, { items: items.filter((_, idx) => idx !== i) });
  };
  const saveItem = (i: number, patch: { dose: string; freq: string }) => {
    updateProtocol(stack.id, {
      items: items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)),
    });
    setEditingIdx(null);
  };

  return (
    <Card>
      <View style={styles.cardHead}>
        <Pressable style={{ flex: 1 }} onPress={() => setExpanded((v) => !v)}>
          <Text style={[styles.stackName, { color: colors.white }]}>{stack.name}</Text>
          <Text style={[styles.stackMeta, { color: colors.mutedHi }]}>
            {items.length} compound{items.length === 1 ? '' : 's'} · {stack.weeks ?? 8} weeks
          </Text>
        </Pressable>
        <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={8}>
          <Icon name={expanded ? 'chevD' : 'chevR'} size={16} color={colors.mutedHi} />
        </Pressable>
      </View>

      {expanded && (
        <View style={{ gap: 8, marginTop: 10 }}>
          {items.map((it, i) => (
            <Pressable
              key={`${it.compound}-${i}`}
              onPress={() => setEditingIdx(i)}
              style={[styles.itemRow, { backgroundColor: colors.bg, borderColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.itemName, { color: colors.white }]}>{it.compound}</Text>
                <Text style={[styles.itemMeta, { color: colors.mutedHi }]}>
                  {it.dose} · {typeof it.freq === 'string' ? it.freq : 'Custom'}
                </Text>
              </View>
              <Pressable onPress={() => removeItem(i)} hitSlop={8} style={[styles.iconBtn, { borderColor: colors.border }]}>
                <Icon name="x" size={12} color={colors.muted} />
              </Pressable>
            </Pressable>
          ))}
          {items.length === 0 && (
            <Text style={[styles.noItems, { color: colors.muted }]}>No compounds yet.</Text>
          )}

          <Pressable
            onPress={() => setPickerOpen(true)}
            style={[styles.addItemBtn, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
          >
            <Icon name="plus" size={13} color={colors.em} strokeWidth={2.6} />
            <Text style={[styles.addItemText, { color: colors.em }]}>Add compound</Text>
          </Pressable>

          {/* Stack actions */}
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => {
                setDraftName(stack.name);
                setRenaming(true);
              }}
              style={[styles.actionBtn, { borderColor: colors.border }]}
            >
              <Icon name="edit" size={13} color={colors.text} />
              <Text style={[styles.actionText, { color: colors.text }]}>Rename</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                haptic('light');
                duplicateProtocol(stack.id);
              }}
              style={[styles.actionBtn, { borderColor: colors.border }]}
            >
              <Icon name="save" size={13} color={colors.text} />
              <Text style={[styles.actionText, { color: colors.text }]}>Duplicate</Text>
            </Pressable>
          </View>
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => index > 0 && reorderProtocol(stack.id, -1)}
              disabled={index === 0}
              style={[styles.actionBtn, { borderColor: colors.border, opacity: index === 0 ? 0.4 : 1 }]}
            >
              <Icon name="chevL" size={13} color={colors.text} />
              <Text style={[styles.actionText, { color: colors.text }]}>Up</Text>
            </Pressable>
            <Pressable
              onPress={() => index < total - 1 && reorderProtocol(stack.id, 1)}
              disabled={index === total - 1}
              style={[styles.actionBtn, { borderColor: colors.border, opacity: index === total - 1 ? 0.4 : 1 }]}
            >
              <Icon name="chevR" size={13} color={colors.text} />
              <Text style={[styles.actionText, { color: colors.text }]}>Down</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                haptic('soft');
                removeProtocol(stack.id);
              }}
              style={[styles.actionBtn, { borderColor: colors.redLine }]}
            >
              <Icon name="x" size={13} color={colors.red} />
              <Text style={[styles.actionText, { color: colors.red }]}>Delete</Text>
            </Pressable>
          </View>
        </View>
      )}

      {pickerOpen && <CompoundPicker onPick={addItem} onClose={() => setPickerOpen(false)} />}
      {editingIdx != null && items[editingIdx] && (
        <ItemEditor
          item={items[editingIdx]}
          onSave={(patch) => saveItem(editingIdx, patch)}
          onClose={() => setEditingIdx(null)}
        />
      )}
      {renaming && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setRenaming(false)}>
          <Pressable style={styles.centerBackdrop} onPress={() => setRenaming(false)}>
            <Pressable
              style={[styles.editCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={(e) => e.stopPropagation()}
            >
              <Text style={[styles.editTitle, { color: colors.white }]}>Rename stack</Text>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                autoFocus
                placeholderTextColor={colors.muted}
                style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }]}
              />
              <PrimaryButton
                label="Save"
                icon="check"
                onPress={() => {
                  if (draftName.trim()) renameProtocol(stack.id, draftName.trim());
                  setRenaming(false);
                }}
              />
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </Card>
  );
}

export default function StacksScreen() {
  const { protocols, addProtocol, hydrated } = useAppData();

  const createStack = () => {
    haptic('medium');
    addProtocol({ name: `Stack ${protocols.length + 1}`, items: [], weeks: 8 });
  };

  if (!hydrated) {
    return (
      <View style={{ flex: 1 }}>
        <ListSkeleton rows={4} />
      </View>
    );
  }

  return (
    <ScreenScroll>
      <PrimaryButton label="New stack" icon="plus" onPress={createStack} />
      <SectionLabel>Your stacks</SectionLabel>
      {protocols.length === 0 ? (
        <EmptyState
          icon="vial"
          title="No stacks yet"
          sub="Create a stack, then add compounds from the Library or build one here."
        />
      ) : (
        protocols.map((p, i) => <StackCard key={p.id} stack={p} index={i} total={protocols.length} />)
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stackName: { fontSize: 15, fontWeight: '800' },
  stackMeta: { fontSize: 11.5, marginTop: 2 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 9 },
  itemName: { fontSize: 13, fontWeight: '700' },
  itemMeta: { fontSize: 11, marginTop: 1 },
  iconBtn: { width: 26, height: 26, borderRadius: 7, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  noItems: { fontSize: 12, fontStyle: 'italic' },
  addItemBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 10, paddingVertical: 10 },
  addItemText: { fontSize: 12, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderRadius: 9, paddingVertical: 9 },
  actionText: { fontSize: 11.5, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  centerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', padding: 28 },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 18 },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, marginBottom: 10 },
  pickRow: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 5 },
  pickName: { fontSize: 13, fontWeight: '700' },
  pickMeta: { fontSize: 11, marginTop: 1 },
  editCard: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  editTitle: { fontSize: 16, fontWeight: '800' },
  fieldLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 },
  freqWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  freqChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  freqText: { fontSize: 11, fontWeight: '700' },
});
