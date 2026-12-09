import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, TextStyle, View, ViewStyle } from 'react-native';
import { TextStyles } from '@/constants/Typography';

interface AnimatedRollingTextProps {
  text: string;
  variant?: keyof typeof TextStyles;
  color: string;
  align?: ViewStyle['justifyContent'];
  containerStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  /**
   * Skip animating the very first time `text` changes — used so a value
   * settling in from its initial loading placeholder (e.g. '—' -> '$42')
   * doesn't animate; only a later change (like a mask toggle) does.
   * Default true; pass false for a value that has no loading placeholder,
   * so even its first change (necessarily a real toggle) animates.
   */
  skipFirstChange?: boolean;
}

/**
 * Cross-fades to a new value whenever `text` changes, instead of swapping
 * instantly — used for amounts that can be masked behind a hide-balance
 * toggle, so hiding/showing them animates like the main balance does.
 */
export function AnimatedRollingText({
  text,
  variant = 'footnote',
  color,
  align = 'center',
  containerStyle,
  textStyle,
  skipFirstChange = true,
}: AnimatedRollingTextProps) {
  const [display, setDisplay] = useState(text);
  const prevRef = useRef(text);
  const hasChangedRef = useRef(false);
  // eslint-disable-next-line react-hooks/refs -- stable Animated.Value created once; .current is the ref's own escape hatch for imperative values
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (text === prevRef.current) return;
    prevRef.current = text;

    if (skipFirstChange && !hasChangedRef.current) {
      hasChangedRef.current = true;
      setDisplay(text);
      return;
    }
    hasChangedRef.current = true;

    Animated.timing(opacity, { toValue: 0, duration: 120, useNativeDriver: false }).start(() => {
      setDisplay(text);
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: false }).start();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opacity is a stable ref
  }, [text, skipFirstChange]);

  return (
    <View style={[{ flexDirection: 'row', justifyContent: align }, containerStyle]}>
      <Animated.Text style={[TextStyles[variant], { color, opacity }, textStyle]}>
        {display}
      </Animated.Text>
    </View>
  );
}
