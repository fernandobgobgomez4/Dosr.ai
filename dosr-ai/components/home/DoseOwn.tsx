// A compound of their own, added without leaving the Dose card (D5). Name, type, unit and route; the
// Library's form has the rest. Unrated and filed as Other until they say so, as in onboarding (E14, E16).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { QuadCard } from './QuadCard';
import { Btn, Chip, Chips } from '../nutrition/kit';
import { TextField } from '../ui';
import { fieldLabel } from '../Input';
import { useTheme } from '../../lib/ThemeContext';
import { CATEGORIES, ROUTES, compoundKey, resolveCompound } from '../../lib/compounds';
import { TEXT_RULES, applyRule } from '../../lib/textRules';
import { SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import type { CustomCompound } from '../../lib/AppDataContext';

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={fieldLabel(colors)}>{label}</Text>
      <Chips>{children}</Chips>
    </View>
  );
}

export function DoseOwn({ typed, units, mine, above, onBack, onLeave, onAdd, onUse }: {
  typed: string;
  units: string[];
  mine: CustomCompound[];
  above?: React.ReactNode;
  onBack: (name: string) => void;
  onLeave: () => void;
  onAdd: (c: CustomCompound) => void;
  /** The name turned out to be one we already have. */
  onUse: (name: string) => void;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState(() => applyRule(TEXT_RULES.compound, typed).value);
  const [cat, setCat] = useState('other');
  const [unit, setUnit] = useState('mcg');
  const [route, setRoute] = useState('SubQ');
  // The Library's own rule: case, spaces and dashes don't make a second compound (C7 #9).
  const k = compoundKey(name);
  const have = k ? resolveCompound(name)?.name ?? mine.find((c) => compoundKey(c.name) === k)?.name : undefined;
  const add = () => onAdd({ id: 1000 + Date.now(), name: name.trim(), cat, cls: '', hl: '—', risk: null, riskSetByUser: false, unit, route, desc: '', custom: true });
  return (
    <QuadCard card="dose" title="Your compound" view="own" above={above} onClose={() => onBack(name.trim())} onLeave={onLeave} footer={<Btn kind="primary" size="xl" lines={1} disabled={!name.trim()} label={have ? `Use ${have}` : name.trim() ? 'Add it' : 'Type a name'} onPress={() => (have ? onUse(have) : add())} />}>
      <View style={{ gap: SPACE.lg, paddingBottom: SPACE.xl }}>
        <View>
          <TextField label="Name" value={name} onChangeText={(t) => setName(applyRule(TEXT_RULES.compound, t).value)} maxLength={TEXT_RULES.compound.max} accessibilityLabel="Compound name" returnKeyType="done" />
          {have ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.caption, { color: colors.mutedHi, marginTop: SPACE.sm }]}>You already have {have}.</Text> : null}
        </View>
        {have ? null : (
          <>
            <Group label="Type">{CATEGORIES.map((c) => <Chip key={c.id} height={44} label={c.l} on={cat === c.id} onPress={() => setCat(c.id)} />)}</Group>
            <Group label="Unit">{units.map((u) => <Chip key={u} height={44} label={u} on={unit === u} onPress={() => setUnit(u)} />)}</Group>
            <Group label="Route">{ROUTES.map((r) => <Chip key={r} height={44} label={r} on={route === r} onPress={() => setRoute(r)} />)}</Group>
          </>
        )}
      </View>
    </QuadCard>
  );
}
