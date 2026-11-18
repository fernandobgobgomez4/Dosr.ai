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
import React, { useCallback, useMemo, useRef } from 'react';
import { MOTION } from '../lib/motion';
import { View, type ScrollViewProps, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, type GestureType } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

const CLOSE_PX = 110;
const CLOSE_VELOCITY = 900;

export type SheetDrag = {
  /** Put on the sheet's Animated.View: it follows the finger. */
  style: StyleProp<ViewStyle>;
  /** The grip's gesture (header zone). */
  grip: GestureType;
  /** The body's gesture, run alongside its scroll view. */
  body: GestureType;
  native: GestureType;
  onScroll: ReturnType<typeof useAnimatedScrollHandler>;
};

export function useSheetDrag(onClose: () => void): SheetDrag {
  const y = useSharedValue(0);
  const scrollY = useSharedValue(0);
  // Where the finger was when the body's scroll reached the top: the sheet moves from there,
  // not from where the touch began, so it never jumps.
  const base = useSharedValue(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const fire = useCallback(() => closeRef.current(), []);

  const gestures = useMemo(() => {
    const finish = (dy: number, vy: number) => {
      'worklet';
      if (dy > CLOSE_PX || (vy > CLOSE_VELOCITY && dy > 20)) {
        y.value = withTiming(900, { duration: 180 }, (done) => {
          if (done) runOnJS(fire)();
        });
      } else {
        y.value = withSpring(0, MOTION.character.sheetSnap);
      }
    };
    const grip = Gesture.Pan()
      .activeOffsetY(6)
      .failOffsetX([-24, 24])
      .onUpdate((e) => {
        y.value = Math.max(0, e.translationY);
      })
      .onEnd((e) => finish(y.value, e.velocityY));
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
  }, [y, scrollY, base, fire]);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return { style, onScroll, ...gestures };
}

/** Gestures inside a React Native <Modal> need their own root on Android. */
export function SheetRoot({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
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
        <View style={{ paddingTop: 10, paddingBottom: 6, alignItems: 'center' }}>
          <View style={{ width: 48, height: 5, borderRadius: 3, backgroundColor: color }} />
        </View>
        {children}
      </View>
    </GestureDetector>
  );
}

/** The sheet's scrolling body: pulling down once it's at the top drags the sheet. */
export function SheetScroll({ drag, children, ...props }: ScrollViewProps & { drag: SheetDrag; children: React.ReactNode }) {
  return (
    <GestureDetector gesture={drag.body}>
      <View collapsable={false} style={{ flexShrink: 1 }}>
        <GestureDetector gesture={drag.native}>
          <Animated.ScrollView {...props} bounces={false} onScroll={drag.onScroll} scrollEventThrottle={16}>
            {children}
          </Animated.ScrollView>
        </GestureDetector>
      </View>
    </GestureDetector>
  );
}
