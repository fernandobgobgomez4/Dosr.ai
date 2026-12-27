// Swipe down to close, for every hand-built bottom sheet (Alex 1.0.5: "you
// can't swipe down, you have to tap the tiny sliver at the top"). The grabber
// used to be a picture of a handle; this makes it, and the sheet, a handle.
//
//   const drag = useSheetDrag(onClose);
//   <Modal …><SheetRoot>                       ← Android: gestures inside a Modal need their own root
//     <Animated.View style={[sheetStyle, drag.style]}>
//       <SheetGrip drag={drag} color={…}>…title row…</SheetGrip>   ← drag here, always
//       <SheetScroll drag={drag}>…</SheetScroll>                    ← and here, once scrolled to the top
//
// Rules: down past 110 px or a quick flick closes; anything less springs back.
// Sideways moves fail the drag, so sliders and swipeable rows keep working.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../lib/motion';
import { View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, type GestureType } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { SPACE } from '../lib/theme';
import { useHoldsTour } from '../lib/tourFlags';
import { useKeepFocusVisible } from './SheetKeyboard';

const CLOSE_PX = 110;
const CLOSE_VELOCITY = 900;
/** Off the bottom of any phone: where a dropped (or not yet risen) sheet sits. */
export const DROP_PX = 900;
const DROP_MS = 180;
const STAY_CHECK_MS = 150;

export type SheetDrag = {
  /** Put on the sheet's Animated.View: it follows the finger. */
  style: StyleProp<ViewStyle>;
  /** How far the sheet is pushed down (0 = open, DROP_PX = gone), e.g. to fade a scrim with it. */
  y: SharedValue<number>;
  /**
   * Drop the sheet the way a swipe does (180 ms), then call onClose. For buttons and scrim taps.
   * If a finger grabs the sheet mid-drop, `cancelled` runs instead (the sheet is staying).
   * `then` runs in place of onClose (a title X with its own handler).
   */
  drop: (cancelled?: () => void, then?: () => void) => void;
  /** The grip's gesture (header zone). */
  grip: GestureType;
  /** The body's gesture, run alongside its scroll view. */
  body: GestureType;
  native: GestureType;
  onScroll: ReturnType<typeof useAnimatedScrollHandler>;
  /** The body scroll's offset (keeps a focused field in view, SheetKeyboard). */
  scrollY: SharedValue<number>;
};

/**
 * `enter: true` = the sheet starts below the screen and rises on MOTION.spring.soft (the confirm
 * sheet, lab TFTeMJiRds2yS4eDcwo3Lk pick 2-B), or on `enterSpring` (the kit Sheet and LiteSheet:
 * MOTION.arrive.sheet, E5); leave it off when the Modal slides the sheet in. `reduced` (Reduce
 * Motion): it is simply there.
 */
export function useSheetDrag(
  onClose: () => void,
  opts?: { enter?: boolean; enterSpring?: { damping: number; stiffness: number; mass?: number }; reduced?: boolean },
): SheetDrag {
  const enter = !!opts?.enter && !opts?.reduced;
  const enterSpring = opts?.enterSpring ?? MOTION.spring.soft;
  const y = useSharedValue(enter ? DROP_PX : 0);
  const scrollY = useSharedValue(0);
  // Where the finger was when the body's scroll reached the top: the sheet moves from there,
  // not from where the touch began, so it never jumps.
  const base = useSharedValue(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // A close that doesn't unmount the sheet (a sub-view's back, a busy no-op, a parent that only swaps the
  // content) must not leave it dropped off screen with its Modal still taking every touch: if it is still
  // mounted 150 ms after its close ran (a normal close has unmounted it long before), it springs back up
  // (E5 verifier r1/r2).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // The pending stay-check: a new drop or a grab cancels it, so it can't spring back over a second close.
  const stay = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearStay = useCallback(() => {
    if (stay.current) clearTimeout(stay.current);
    stay.current = null;
  }, []);
  useEffect(() => clearStay, [clearStay]);
  const settle = useCallback(
    (close: () => void) => {
      close();
      clearStay();
      stay.current = setTimeout(() => {
        stay.current = null;
        if (mounted.current) y.value = withSpring(0, MOTION.character.sheetSnap);
      }, STAY_CHECK_MS);
    },
    [y, clearStay],
  );
  const fire = useCallback(() => settle(closeRef.current), [settle]);

  useEffect(() => {
    if (enter) y.value = withSpring(0, enterSpring);
    // the spring is read once, at the rise
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enter, y]);

  // A drop's callbacks stay on the JS side, keyed by a number. Only that number crosses to the UI thread and
  // back: a JS function handed back through runOnJS as an ARGUMENT arrives as a plain object on a device, so
  // settle(then) threw "Object is not a function" and crashed the app on every title X / Save that drops a
  // sheet (D1, TestFlight 51: History card X). Only RELEASE builds show it: web has no UI thread, and a
  // debug build wraps the function in a callable stub, so testing in a dev client proves nothing.
  const drops = useRef(new Map<number, { cancelled?: () => void; then?: () => void }>());
  const dropSeq = useRef(0);
  const dropEnded = useCallback(
    (id: number, done: boolean) => {
      const d = drops.current.get(id);
      drops.current.delete(id);
      if (!d) return;
      if (done) {
        if (d.then) settle(d.then);
        else fire();
      } else d.cancelled?.();
    },
    [fire, settle],
  );
  const drop = useCallback((cancelled?: () => void, then?: () => void) => {
    clearStay();
    const id = ++dropSeq.current;
    drops.current.set(id, { cancelled, then });
    y.value = withTiming(DROP_PX, { duration: DROP_MS }, (done) => {
      runOnJS(dropEnded)(id, !!done);
    });
  }, [y, dropEnded, clearStay]);

  const gestures = useMemo(() => {
    const finish = (dy: number, vy: number) => {
      'worklet';
      if (dy > CLOSE_PX || (vy > CLOSE_VELOCITY && dy > 20)) {
        y.value = withTiming(DROP_PX, { duration: DROP_MS }, (done) => {
          if (done) runOnJS(fire)();
        });
      } else {
        y.value = withSpring(0, MOTION.character.sheetSnap);
      }
    };
    const grip = Gesture.Pan()
      .activeOffsetY(6)
      .failOffsetX([-24, 24])
      .onStart(() => {
        base.value = y.value; // caught mid-rise: move from where it is, not jump to the finger
        runOnJS(clearStay)();
      })
      .onUpdate((e) => {
        y.value = Math.max(0, base.value + e.translationY);
      })
      // How far the finger pulled down decides, not where the sheet is (caught mid-rise it sits low).
      .onEnd((e) => finish(e.translationY, e.velocityY));
    const native = Gesture.Native();
    const body = Gesture.Pan()
      .activeOffsetY(10)
      .failOffsetX([-18, 18])
      .simultaneousWithExternalGesture(native)
      .onStart(() => {
        base.value = 0;
      })
      .onUpdate((e) => {
        if (scrollY.value > 1 && y.value === 0) {
          base.value = e.translationY; // still scrolling the list back up
          return;
        }
        y.value = Math.max(0, e.translationY - base.value);
      })
      .onEnd((e) => finish(y.value, e.velocityY));
    return { grip, body, native };
  }, [y, scrollY, base, fire, clearStay]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return { style, y, drop, onScroll, scrollY, ...gestures };
}

/** Gestures inside a React Native <Modal> need their own root on Android. */
export function SheetRoot({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  useHoldsTour();
  return <GestureHandlerRootView style={[{ flex: 1 }, style]}>{children}</GestureHandlerRootView>;
}

/**
 * The handle: a full-width strip with a 48 × 5 bar (up from 38-44 × 4-5), and whatever header
 * sits under it. Dragging anywhere in here moves the sheet.
 */
export function SheetGrip({ drag, color, children, style }: { drag: SheetDrag; color: string; children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <GestureDetector gesture={drag.grip}>
      <View collapsable={false} style={style} accessibilityHint="Swipe down to close">
        <View style={{ paddingTop: SPACE.md, paddingBottom: SPACE.sm, alignItems: 'center' }}>
          <View style={{ width: 48, height: 5, borderRadius: 3, backgroundColor: color }} />
        </View>
        {children}
      </View>
    </GestureDetector>
  );
}

/** The sheet's scrolling body: pulling down once it's at the top drags the sheet. `scrollRef` scrolls it from code. */
export function SheetScroll({ drag, children, scrollRef, onContentSizeChange, onLayout, ...props }: ScrollViewProps & { drag: SheetDrag; children: React.ReactNode; scrollRef?: React.Ref<Animated.ScrollView> }) {
  // Its own handle on the scroll too, so a focused field can be kept above the keyboard.
  const own = useRef<Animated.ScrollView | null>(null);
  const frame = useRef<View | null>(null);
  const [contentH, setContentH] = useState(0);
  const [viewH, setViewH] = useState(0);
  const ref = useCallback(
    (node: Animated.ScrollView | null) => {
      own.current = node;
      if (typeof scrollRef === 'function') scrollRef(node);
      else if (scrollRef) (scrollRef as React.MutableRefObject<Animated.ScrollView | null>).current = node;
    },
    [scrollRef],
  );
  const offset = useCallback(() => drag.scrollY.value, [drag.scrollY]);
  useKeepFocusVisible(own as React.RefObject<Animated.ScrollView | null>, frame, offset, contentH, viewH);
  return (
    <GestureDetector gesture={drag.body}>
      <View ref={frame} collapsable={false} style={{ flexShrink: 1 }}>
        <GestureDetector gesture={drag.native}>
          <Animated.ScrollView
            ref={ref}
            {...props}
            onContentSizeChange={(w, hh) => {
              setContentH(hh);
              onContentSizeChange?.(w, hh);
            }}
            onLayout={(e) => {
              setViewH(e.nativeEvent.layout.height);
              onLayout?.(e);
            }}
            bounces={false}
            onScroll={drag.onScroll}
            scrollEventThrottle={16}
          >
            {children}
          </Animated.ScrollView>
        </GestureDetector>
      </View>
    </GestureDetector>
  );
}
