import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';

const OPEN = { duration: 220, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 160, easing: Easing.in(Easing.cubic) };

interface SlideRevealProps {
  visible: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  distance?: number;
}

export function SlideReveal({ visible, children, style, distance = 10 }: SlideRevealProps) {
  const [mounted, setMounted] = useState(visible);
  // eslint-disable-next-line react-hooks/refs -- RN Animated.Value is an imperative node, created once and read via interpolate() at render time
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;

  useEffect(() => {
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: keep rendering while the close animation plays out
      setMounted(true);
      Animated.timing(anim, { toValue: 1, useNativeDriver: true, ...OPEN }).start();
    } else {
      Animated.timing(anim, { toValue: 0, useNativeDriver: true, ...CLOSE }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, anim]);

  if (!mounted) return null;

  /* eslint-disable react-hooks/refs -- RN Animated.Value is an imperative node meant to be read via interpolate() at render time */
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-distance, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
  /* eslint-enable react-hooks/refs */
}
