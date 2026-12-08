// Sheets and the keyboard (1.0.9 tunneling E, 12-08). Before, every sheet wrapped itself in a
// KeyboardAvoidingView that only ran on iOS, so on Android the keyboard covered the lower rows and
// the Log / Done button, and on iOS a tall sheet still hid rows under it.
//
// The rule now, for every sheet built on this: while a text field is focused the sheet may grow to
// the full height above the keyboard, and the focused field, the rows it makes and the footer button
// stay visible. Nothing usable sits under the keyboard, on iOS or Android.
//
// How: the keyboard's height comes from the Keyboard events; how much of it actually covers the
// sheet is measured, not assumed. If the window already shrank for the keyboard (Android resize
// mode), the sheet's container got shorter by that much and only the rest is padded. So it is right
// whether or not the OS moved anything itself.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Animated from 'react-native-reanimated';
import { Keyboard, LayoutAnimation, Platform, TextInput, View, type DimensionValue, type KeyboardEvent, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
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

const SHOW = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

/**
 * Stands in for KeyboardAvoidingView around a sheet. Fills its parent (flex 1); its children lay out
 * as before. While the keyboard is up it pads its bottom by exactly the part of the keyboard that
 * covers it, and tells the sheet (useSheetKeyboard) how much room there is.
 */
export function SheetKeyboard({ children, style, pointerEvents }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; pointerEvents?: 'box-none' | 'auto' }) {
  const insets = useSafeAreaInsets();
  const [kb, setKb] = useState(0);
  const [h, setH] = useState(0);
  // The container's height with the keyboard down: anything it loses later is the OS resizing for us.
  const base = useRef(0);
  useEffect(() => {
    const animate = (e?: KeyboardEvent) => {
      if (Platform.OS === 'ios' && e?.duration) {
        LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
      }
    };
    const show = Keyboard.addListener(SHOW, (e) => {
      animate(e);
      setKb(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener(HIDE, (e) => {
      animate(e);
      setKb(0);
    });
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
  const shrunk = kb && base.current ? Math.max(0, base.current - h) : 0;
  const pad = kb ? Math.max(0, kb - shrunk) : 0;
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

type Scrollable = { scrollTo: (o: { y: number; animated?: boolean }) => void };
type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void };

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
  useEffect(() => {
    if (!open || !viewH) return;
    const id = setTimeout(() => {
      const input = TextInput.State.currentlyFocusedInput() as unknown as Measurable | null;
      const box = frame.current;
      if (!input || !box) return;
      box.measureInWindow((_x, top, _w, height) => {
        input.measureInWindow((_ix, iy, _iw, ih) => {
          // Only fields inside this scroll (the footer's are already above the keyboard).
          if (iy + ih < top - 1 || iy > top + height + 1 || !ih) return;
          const at = offset();
          const fieldTop = iy - top + at;
          const fieldBottom = fieldTop + ih;
          const max = Math.max(0, contentH - height);
          const gap = SPACE.md;
          // As far down as the content goes (to show the rows under the field) but never so far the
          // field leaves the top; and at least far enough that its bottom clears the view.
          const want = Math.min(Math.max(fieldBottom + gap - height, Math.min(max, fieldTop - gap)), Math.max(0, fieldTop - gap));
          const y = Math.max(0, Math.min(max, want));
          if (Math.abs(y - at) > 2) scroll.current?.scrollTo({ y, animated: true });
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
