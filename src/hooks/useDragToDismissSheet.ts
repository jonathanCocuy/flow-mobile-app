import { useEffect } from 'react';
import { Dimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useSharedValue, useAnimatedStyle, withSpring, withTiming, runOnJS } from 'react-native-reanimated';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SPRING = { damping: 18, stiffness: 170 };
const ENTRANCE = { duration: 280, easing: Easing.out(Easing.cubic) };
const DISMISS_DISTANCE = 100;
const DISMISS_VELOCITY = 800;

/**
 * Drives a bottom sheet's slide-in/out and drag-to-dismiss gesture entirely on
 * the UI thread (Reanimated + Gesture Handler), so it stays smooth even when
 * the JS thread is busy. Mirrors the old PanResponder threshold (dy>100 or
 * vy>0.8 px/ms, i.e. 800 px/s here since Reanimated reports velocity per second).
 */
export function useDragToDismissSheet(visible: boolean, onClose: () => void) {
  const translateY = useSharedValue(SCREEN_HEIGHT);

  useEffect(() => {
    if (visible) {
      translateY.value = SCREEN_HEIGHT;
      translateY.value = withTiming(0, ENTRANCE);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- translateY is a stable shared-value ref
  }, [visible]);

  function dismiss() {
    // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value, mutated by design
    translateY.value = withTiming(SCREEN_HEIGHT, { duration: 220 }, finished => {
      if (finished) runOnJS(onClose)();
    });
  }

  const panGesture = Gesture.Pan()
    .onUpdate(e => {
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value, mutated by design
      if (e.translationY > 0) translateY.value = e.translationY;
    })
    .onEnd(e => {
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) {
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value, mutated by design
        translateY.value = withTiming(SCREEN_HEIGHT, { duration: 220 }, finished => {
          if (finished) runOnJS(onClose)();
        });
      } else {
        translateY.value = withSpring(0, SPRING);
      }
    });

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return { panGesture, animatedSheetStyle, dismiss };
}
