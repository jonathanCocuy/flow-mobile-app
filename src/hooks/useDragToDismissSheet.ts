import { useEffect } from 'react';
import { Dimensions } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, SharedValue, useSharedValue, useAnimatedStyle, withSpring, withTiming, runOnJS } from 'react-native-reanimated';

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
 *
 * `scrollY`, when the sheet wraps a scrollable list, is that list's live
 * scroll offset: the drag only moves/dismisses the sheet while it reads <= 0
 * (scrolled to the top), so the same downward drag scrolls the list instead
 * everywhere else. Sheets without scrollable content can omit it.
 */
export function useDragToDismissSheet(visible: boolean, onClose: () => void, scrollY?: SharedValue<number>) {
  const translateY = useSharedValue(SCREEN_HEIGHT);
  const fallbackScrollY = useSharedValue(0);
  const scroll = scrollY ?? fallbackScrollY;
  // translationY is cumulative since the finger went down, which includes
  // whatever distance was spent scrolling the list back to its top before
  // the gate below opens. Without subtracting that out, reaching the top
  // after a long scroll reads as a huge drag and dismisses immediately.
  const dragBaseline = useSharedValue<number | null>(null);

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
    // Only take over for a predominantly vertical drag — a horizontal one
    // (e.g. scrolling a row of category chips) fails this gesture quickly
    // instead of stealing the touch, so it falls through to that ScrollView.
    .activeOffsetY([-10, 10])
    .failOffsetX([-10, 10])
    .onBegin(() => {
      dragBaseline.value = null;
    })
    .onUpdate(e => {
      if (scroll.value <= 0) {
        let baseline = dragBaseline.value;
        if (baseline === null) {
          baseline = e.translationY;
          dragBaseline.value = baseline;
        }
        const drag = e.translationY - baseline;
        // eslint-disable-next-line react-hooks/immutability -- Reanimated shared value, mutated by design
        if (drag > 0) translateY.value = drag;
      } else {
        dragBaseline.value = null;
      }
    })
    .onEnd(e => {
      const baseline = dragBaseline.value;
      const drag = baseline === null ? 0 : e.translationY - baseline;
      if (baseline !== null && (drag > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY)) {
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
