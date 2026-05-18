// Calculators — reconstitution, unit conversion and cost-per-dose. Ported
// from the web build's CalcScreen (App.jsx.txt:6062) and its sub-calculators.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { Card, ScreenScroll, Segmented, StatTile, TextField } from '../../components/ui';

const num = (s: string) => {
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
};

function ReconCalc() {
  const { colors } = useTheme();
  const [vialMg, setVialMg] = useState('5');
  const [waterMl, setWaterMl] = useState('2');
  const [doseMcg, setDoseMcg] = useState('250');

  const r = useMemo(() => {
    const conc = num(waterMl) > 0 ? num(vialMg) / num(waterMl) : 0; // mg/mL
    const doseMg = num(doseMcg) / 1000;
    const drawMl = conc > 0 ? doseMg / conc : 0;
    const units = drawMl * 100; // U-100 insulin syringe
    const dosesPerVial = doseMg > 0 ? num(vialMg) / doseMg : 0;
    return { conc, drawMl, units, dosesPerVial };
  }, [vialMg, waterMl, doseMcg]);

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={{ gap: 12 }}>
          <TextField label="PEPTIDE IN VIAL (mg)" value={vialMg} onChangeText={setVialMg} keyboardType="decimal-pad" />
          <TextField label="BAC WATER ADDED (mL)" value={waterMl} onChangeText={setWaterMl} keyboardType="decimal-pad" />
          <TextField label="DESIRED DOSE (mcg)" value={doseMcg} onChangeText={setDoseMcg} keyboardType="decimal-pad" />
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="Draw" value={`${r.units.toFixed(1)} u`} accent />
        <StatTile label="Volume" value={`${r.drawMl.toFixed(3)} mL`} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="Concentration" value={`${r.conc.toFixed(2)} mg/mL`} />
        <StatTile label="Doses / vial" value={`${Math.floor(r.dosesPerVial)}`} />
      </View>
      <Text style={[styles.hint, { color: colors.muted }]}>
        Draw {r.units.toFixed(1)} units on a U-100 insulin syringe for a {doseMcg || 0} mcg dose.
      </Text>
    </View>
  );
}

function ConvertCalc() {
  const [val, setVal] = useState('1');
  const [from, setFrom] = useState('mg');
  const n = num(val);
  const toMcg = from === 'g' ? n * 1_000_000 : from === 'mg' ? n * 1000 : n;

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={{ gap: 12 }}>
          <TextField label="AMOUNT" value={val} onChangeText={setVal} keyboardType="decimal-pad" />
          <Segmented
            options={[
              { key: 'g', label: 'g' },
              { key: 'mg', label: 'mg' },
              { key: 'mcg', label: 'mcg' },
            ]}
            value={from}
            onChange={setFrom}
          />
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="Grams" value={`${(toMcg / 1_000_000).toLocaleString()}`} />
        <StatTile label="Milligrams" value={`${(toMcg / 1000).toLocaleString()}`} />
        <StatTile label="Micrograms" value={`${toMcg.toLocaleString()}`} accent />
      </View>
    </View>
  );
}

function CostCalc() {
  const { colors } = useTheme();
  const [price, setPrice] = useState('60');
  const [vialMg, setVialMg] = useState('5');
  const [doseMcg, setDoseMcg] = useState('250');

  const doseMg = num(doseMcg) / 1000;
  const dosesPerVial = doseMg > 0 ? num(vialMg) / doseMg : 0;
  const costPerDose = dosesPerVial > 0 ? num(price) / dosesPerVial : 0;

  return (
    <View style={{ gap: 12 }}>
      <Card>
        <View style={{ gap: 12 }}>
          <TextField label="VIAL PRICE ($)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
          <TextField label="PEPTIDE IN VIAL (mg)" value={vialMg} onChangeText={setVialMg} keyboardType="decimal-pad" />
          <TextField label="DOSE PER USE (mcg)" value={doseMcg} onChangeText={setDoseMcg} keyboardType="decimal-pad" />
        </View>
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatTile label="Cost / dose" value={`$${costPerDose.toFixed(2)}`} accent />
        <StatTile label="Doses / vial" value={`${Math.floor(dosesPerVial)}`} />
      </View>
      <Text style={[styles.hint, { color: colors.muted }]}>
        At {doseMcg || 0} mcg per use, one vial lasts {Math.floor(dosesPerVial)} doses.
      </Text>
    </View>
  );
}

export default function CalcScreen() {
  const [tab, setTab] = useState('recon');
  return (
    <ScreenScroll>
      <Segmented
        options={[
          { key: 'recon', label: 'Reconstitute' },
          { key: 'convert', label: 'Convert' },
          { key: 'cost', label: 'Cost' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'recon' && <ReconCalc />}
      {tab === 'convert' && <ConvertCalc />}
      {tab === 'cost' && <CostCalc />}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, lineHeight: 18 },
});
