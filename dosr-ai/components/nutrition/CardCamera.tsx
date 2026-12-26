// The food card's camera (D4, 12-26: once a card is open you stay in it). It sits where the "What did you
// eat?" box is: `SnapView` takes a photo of the plate, `ScanView` reads a barcode. Same box for both, and
// the camera is off the moment the view closes, the tab is left or the app goes to the background.
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { CameraView, useCameraPermissions, type CameraViewProps } from 'expo-camera';
import { Pressable } from '../Pressable';
import { AppTextInput } from '../Input';
import { ShutterLoader } from '../ShutterLoader';
import { haptic } from '../../lib/haptics';
import type { Food } from '../../lib/foods';
import { DARK_PALETTE, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { A, BOLD, Btn, MONO, useKit } from './kit';
import { BARCODE_TYPES, useBarcodeLookup } from './useBarcodeLookup';

/** Over the camera the frame is dark on every look, so what sits on it keeps Dark's colours (E9). */
const CAMERA = DARK_PALETTE;

/** Asks once per open: a "no" isn't asked again at once (on Android the second one is for good), only by the
 *  "Allow camera" button. `off` = turned down for good, so only Settings can turn it on; it's read again when
 *  they come back from there. */
function useCamera() {
  const [permission, request, read] = useCameraPermissions();
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || !permission || permission.granted || !permission.canAskAgain) return;
    asked.current = true;
    void request();
  }, [permission, request]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void read(); });
    return () => sub.remove();
  }, [read]);
  return { granted: !!permission?.granted, denied: !!permission && !permission.granted, off: !!permission && !permission.granted && !permission.canAskAgain, request };
}

/** Is the app in front, and is this tab? The camera only runs while both are true. */
function useInFront() {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s !== 'background'));
    return () => sub.remove();
  }, []);
  return focused && active;
}

/** `on` = allowed and in front: the camera never mounts before the permission is known. */
function CameraBox({ camera, on, height, children, ...props }: CameraViewProps & { camera?: React.Ref<CameraView>; on: boolean; height: number; children?: React.ReactNode }) {
  const k = useKit();
  return (
    <View style={{ flexGrow: 1, minHeight: height, borderRadius: RADIUS.lg, overflow: 'hidden', borderWidth: 1, borderColor: k.line, backgroundColor: CAMERA.bg }}>
      {on ? <CameraView ref={camera} style={StyleSheet.absoluteFill} {...props} /> : null}
      {children}
    </View>
  );
}

/** One line in place of the camera, with the way to turn it on. */
function CameraOff({ off, line, onAllow }: { off: boolean; line: string; onAllow: () => void }) {
  const k = useKit();
  return (
    <>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, ...BOLD, color: k.text }}>{line}</Text>
      {off ? <Btn label="Open Settings" size="lg" onPress={() => void Linking.openSettings()} /> : <Btn label="Allow camera" kind="primary" size="lg" onPress={onAllow} />}
    </>
  );
}

function Status({ text }: { text: string }) {
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', bottom: SPACE.md, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderRadius: RADIUS.md, backgroundColor: CAMERA.scrim }}>
      <ShutterLoader size={16} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: CAMERA.ink }}>{text}</Text>
    </View>
  );
}

/** Snap it. `photo` = the picture being read: it stays in the box until the foods are back. */
export function SnapView({ photo, onPhoto, onLibrary, onType }: { photo: string | null; onPhoto: (uri: string) => void; onLibrary: () => void; onType: () => void }) {
  const cam = useRef<CameraView>(null);
  const { granted, denied, off, request } = useCamera();
  const on = useInFront() && granted;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<'start' | 'shot' | null>(null);
  const [taking, setTaking] = useState(false);
  // One shot at a time, by number: closing the view or losing the camera (the app in the background)
  // drops the shot in flight, so a photo they backed out of is never read, and the shutter works again.
  const shot = useRef(0);
  const busy = useRef(false);
  useEffect(() => {
    if (!on) return;
    return () => {
      shot.current += 1;
      busy.current = false;
      setReady(false);
      setTaking(false);
    };
  }, [on]);
  const shoot = async () => {
    if (busy.current || !ready || !cam.current) return;
    busy.current = true;
    const no = ++shot.current;
    haptic('medium');
    setFailed(null);
    setTaking(true);
    const uri = await cam.current.takePictureAsync({ quality: 0.7 }).then((p) => p?.uri, () => undefined);
    if (no !== shot.current) return;
    busy.current = false;
    setTaking(false);
    if (uri) onPhoto(uri);
    else setFailed('shot');
  };
  if (photo) {
    return (
      <View accessibilityLabel="Your photo" style={{ flexGrow: 1, minHeight: 280, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: CAMERA.bg }}>
        <Image source={{ uri: photo }} resizeMode="cover" style={StyleSheet.absoluteFill} />
        <Status text="Looking…" />
      </View>
    );
  }
  if (denied) {
    return (
      <>
        <CameraOff off={off} line={off ? 'Camera is off for DOSR-AI. Turn it on in Settings, pick a photo, or type it.' : 'DOSR-AI needs the camera to see your food.'} onAllow={() => void request()} />
        <Btn label="Pick from photos" size="lg" onPress={onLibrary} />
        <Btn label="Type it instead" size="lg" onPress={onType} />
      </>
    );
  }
  return (
    <>
      <CameraBox camera={cam} on={on} height={280} facing="back" onCameraReady={() => { setReady(true); setFailed((f) => (f === 'start' ? null : f)); }} onMountError={() => setFailed('start')}>
        {granted ? (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: SPACE.lg, alignItems: 'center' }}>
            <Pressable onPress={() => void shoot()} disabled={!ready || taking} accessibilityRole="button" accessibilityLabel="Take the photo" style={{ width: 68, height: 68, borderRadius: RADIUS.pill, borderWidth: 4, borderColor: CAMERA.ink, padding: SPACE.xs, opacity: ready && !taking ? 1 : 0.5 }}>
              <View style={{ flex: 1, borderRadius: RADIUS.pill, backgroundColor: CAMERA.ink }} />
            </Pressable>
          </View>
        ) : null}
      </CameraBox>
      {failed ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.red, textAlign: 'center' }}>{failed === 'start' ? "The camera didn't start. Pick a photo, or type it." : "That photo didn't take. Try again, or pick one."}</Text> : null}
      <Btn label="Pick from photos" size="lg" onPress={onLibrary} disabled={taking} />
      {failed === 'start' ? <Btn label="Type it instead" size="lg" onPress={onType} /> : null}
    </>
  );
}

/** Scan it: a hit goes straight on the list. A miss, or no camera, says so in one line. */
export function ScanView({ onFound, onType, onLabel }: { onFound: (food: Food) => void; onType: () => void; onLabel: (code: string) => void }) {
  const k = useKit();
  const { granted, denied, off, request } = useCamera();
  const on = useInFront() && granted;
  const [broken, setBroken] = useState(false); // the camera itself wouldn't start
  // Backed out while a code was being looked up: a late answer adds nothing.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const b = useBarcodeLookup({ onFound: (f) => { if (here.current) onFound(f); } });
  return (
    <>
      {denied ? (
        <CameraOff off={off} line={off ? 'Camera is off for DOSR-AI. Turn it on in Settings, or type the number.' : 'DOSR-AI needs the camera to read barcodes.'} onAllow={() => void request()} />
      ) : (
        <CameraBox on={on} height={200} onCameraReady={() => setBroken(false)} onMountError={() => setBroken(true)} barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }} onBarcodeScanned={(r) => b.onScanned(r.data)}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            {granted ? <View style={{ width: '72%', height: 90, borderWidth: 3, borderColor: CAMERA.ink, borderRadius: RADIUS.lg }} /> : null}
          </View>
          {b.busy ? <Status text="Looking it up…" /> : null}
        </CameraBox>
      )}
      {broken && !denied && !b.error ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, ...BOLD, color: k.text }}>The camera didn&apos;t start. Type the number, or type the food.</Text> : null}
      {b.error ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityLiveRegion="polite" style={{ fontSize: SIZE.sm, lineHeight: 18, ...BOLD, color: k.text }}>{b.error}</Text> : null}
      {b.notFound ? <Btn label="Add it from the label" kind="primary" size="lg" onPress={() => { haptic('light'); onLabel(b.missed.current); }} /> : null}
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <AppTextInput
          maxLength={14}
          value={b.code}
          onChangeText={b.type}
          placeholder="Barcode number"
          placeholderTextColor={A.muted}
          keyboardType="number-pad"
          accessibilityLabel="Barcode number"
          style={{ flex: 1, minWidth: 0, height: 46, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 1, borderColor: b.code ? k.accent : k.line, color: k.white, fontSize: SIZE.md, paddingHorizontal: SPACE.md, ...(b.code ? MONO : BOLD) }}
        />
        <Btn label={b.busy ? '…' : 'Look up'} onPress={() => void b.look(b.code)} disabled={!b.code.trim() || b.busy} size="lg" style={{ width: 96 }} />
      </View>
      {b.error || denied || broken ? <Btn label="Type the food instead" size="lg" onPress={onType} /> : null}
    </>
  );
}
