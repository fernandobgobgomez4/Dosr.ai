// Sheets and the keyboard (1.0.9 tunneling E, 12-08). Before, every sheet wrapped itself in a
// KeyboardAvoidingView that only ran on iOS, so on Android the keyboard covered the lower rows and
// the Log / Done button, and on iOS a tall sheet still hid rows under it.
//
// The rule now, for every sheet built on this: while a text field is focused the sheet may grow to
// the full height above the keyboard, and the focused field, the rows it makes and the footer button
// stay visible. Nothing usable sits under the keyboard, on iOS or Android.
//
// How: the keyboard's height comes from react-native-keyboard-controller's events (D4, 12-08),
// not RN's Keyboard module: on Android every sheet is a Modal, its own window, and stock RN may
// never report the keyboard to it (API 30+). The library's KeyboardProvider (app/_layout.tsx)
// attaches to each Modal's window as it opens, so the events arrive there too. Native: it needs a
// store build (not an OTA, not Expo Go). How much of the keyboard actually covers the sheet is
// measured, not assumed. If the window already shrank for the keyboard (Android resize
// mode), the sheet's container got shorter by that much and only the rest is padded. So it is right
// whether or not the OS moved anything itself.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Animated from 'react-native-reanimated';
import { LayoutAnimation, Platform, TextInput, View, type DimensionValue, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardEvents, type KeyboardEventData } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACE } from '../lib/theme';

type KeyboardSheet = {
  /** The keyboard is up. */
  open: boolean;
  /** The tallest the sheet can be with the keyboard up (under the status bar, above the keyboard), or null when closed. */
  room: number | null;
};

const Ctx = createContext<KeyboardSheet>({ open: false, room: null });
/** Read inside a SheetKeyboard: whether the keyboard is up and how tall the sheet may grow. */
export const useSheetKeyboard = () => useContext(Ctx);

// Show on "will" for both platforms: the library reports the keyboard's final height as it starts
// to move, on Android too, so the footer rises with it instead of after it. A height change
// (suggestion bar) comes as another show. Hide on "did" for Android: there is no keyboard curve to
// animate with there, and dropping the padding at the start would drop the footer under the
// keyboard while it slides away (verifier, D4).
const SHOW = 'keyboardWillShow';
const HIDE = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

/**
 * Stands in for KeyboardAvoidingView around a sheet. Fills its parent (flex 1); its children lay out
 * as before. While the keyboard is up it pads its bottom by exactly the part of the keyboard that
 * covers it, and tells the sheet (useSheetKeyboard) how much room there is.
 */
/** The same `gap`, for a layer drawn over an open Hand card (Add exercise), which doesn't know what it sits on. */
export const KeyboardGap = createContext(0);

export function SheetKeyboard({ children, style, pointerEvents, gap: own }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; pointerEvents?: 'box-none' | 'auto'; /** What already sits under it (Home's tab bar): the keyboard covers that first. */ gap?: number }) {
  const around = useContext(KeyboardGap);
  const gap = own ?? around;
  const insets = useSafeAreaInsets();
  const [kb, setKb] = useState(0);
  const [h, setH] = useState(0);
  // The container's height with the keyboard down: anything it loses later is the OS resizing for us.
  const base = useRef(0);
  const last = useRef(0);
  useEffect(() => {
    // The keyboard's curve only when its height really changes: a second show at the same height
    // (moving between fields) would leave a pending animation for the next unrelated layout.
    const set = (next: number, e?: KeyboardEventData) => {
      if (next === last.current) return;
      last.current = next;
      if (Platform.OS === 'ios' && e?.duration) {
        LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
      }
      setKb(next);
    };
    const show = KeyboardEvents.addListener(SHOW, (e) => set(e.height, e));
    const hide = KeyboardEvents.addListener(HIDE, (e) => set(0, e));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.height;
    if (!kb || !base.current) base.current = next;
    setH(next);
  };
  // The library reports the whole keyboard on both platforms: the app is edge-to-edge, so its
  // provider runs with a translucent navigation bar and does not take the bar off the IME height
  // (RN's own Keyboard did, which is why the bar used to be added back here). A window that really
  // did resize took its share already (shrunk).
  const full = kb;
  const shrunk = kb && base.current ? Math.max(0, base.current - h) : 0;
  const pad = kb ? Math.max(0, full - shrunk - gap) : 0;
  const open = kb > 0;
  const room = open && h ? Math.max(0, h - pad - insets.top - SPACE.sm) : null;
  const value = useMemo(() => ({ open, room }), [open, room]);
  return (
    <Ctx.Provider value={value}>
      <View style={[{ flex: 1 }, style, { paddingBottom: pad }]} onLayout={onLayout} pointerEvents={pointerEvents}>
        {children}
      </View>
    </Ctx.Provider>
  );
}

type Scrollable = { scrollTo: (o: { y: number; animated?: boolean }) => void; getInnerViewRef?: () => unknown };
type Box = (x: number, y: number, w: number, h: number) => void;
type Measurable = { measureInWindow: (cb: Box) => void; measureLayout?: (rel: unknown, ok: Box, fail: () => void) => void };

/**
 * Keeps the focused field on screen inside a sheet's scroll, and as much of what's under it as fits
 * (Quick log's rows appear under its text box). Call from the scroll's host with the scroll's ref, its
 * frame view's ref and its live offset / content height; runs when the keyboard comes up, when the
 * content changes size and when the visible area changes.
 */
export function useKeepFocusVisible(
  scroll: React.RefObject<Scrollable | null>,
  frame: React.RefObject<View | null>,
  offset: () => number,
  contentH: number,
  viewH: number,
) {
  const { open } = useSheetKeyboard();
  const lastH = useRef(contentH);
  useEffect(() => {
    const grew = contentH > lastH.current + 1;
    lastH.current = contentH;
    if (!open || !viewH) return;
    const id = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput() as unknown as Measurable | null;
      if (!input) return;
      const place = (fieldTop: number, ih: number, height: number) => {
        const at = offset();
        const fieldBottom = fieldTop + ih;
        const max = Math.max(0, contentH - height);
        const gap = SPACE.md;
        const visible = fieldTop >= at && fieldBottom <= at + height;
        let y = at;
        if (!visible) {
          // Off screen or cut (under the keyboard too): the least scroll that shows it whole.
          y = fieldBottom + gap > at + height ? fieldBottom + gap - height : fieldTop - gap;
        } else if (grew) {
          // On screen and the content just grew (Quick log's rows under its box): show the new rows,
          // as far as the field can go without leaving the top. Never on a plain focus (verifier).
          y = Math.max(at, Math.min(max, fieldTop - gap));
        }
        y = Math.max(0, Math.min(max, y));
        if (Math.abs(y - at) > 2) scroll.current?.scrollTo({ y, animated: true });
      };
      // Asked of the scroll's own content: a field that isn't inside it (the footer's) fails and is
      // left alone, wherever it sits on screen, and one pushed under the keyboard still counts.
      const inner = scroll.current?.getInnerViewRef?.();
      if (inner && input.measureLayout) {
        input.measureLayout(inner, (_x, y, _w, ih) => ih && place(y, ih, viewH), () => {});
        return;
      }
      const box = frame.current;
      if (!box) return;
      box.measureInWindow((_x, top, _w, height) => {
        input.measureInWindow((_ix, iy, _iw, ih) => {
          if (iy + ih < top - 1 || iy > top + height + 1 || !ih) return;
          place(iy - top + offset(), ih, height);
        });
      });
    }, Platform.OS === 'ios' ? 60 : 120);
    return () => clearTimeout(id);
  }, [open, contentH, viewH, scroll, frame, offset]);
}

/**
 * The sheet's own (animated) frame: its usual max height with the keyboard down, and all the room
 * there is with it up, so the field, the rows under it and the footer button all fit above it.
 */
export function KeyboardRoom({ closedMax, style, children }: { closedMax: DimensionValue; style?: StyleProp<ViewStyle> | StyleProp<ViewStyle>[]; children: React.ReactNode }) {
  const { open, room } = useSheetKeyboard();
  return <Animated.View style={[style, { maxHeight: open && room ? room : closedMax }]}>{children}</Animated.View>;
}
