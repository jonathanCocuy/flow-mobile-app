import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, TextStyle, View, ViewStyle } from 'react-native';
import { TextStyles } from '@/constants/Typography';

interface CharAnim {
  translateY: Animated.Value;
  opacity: Animated.Value;
}

interface AnimatedRollingTextProps {
  text: string;
  variant?: keyof typeof TextStyles;
  color: string;
  align?: ViewStyle['justifyContent'];
  containerStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

function padToSameLength(a: string, b: string): [string, string] {
  const len = Math.max(a.length, b.length);
  return [a.padStart(len, ' '), b.padStart(len, ' ')];
}

/**
 * Renders text as individually-animated characters: whenever `text` changes,
 * the differing characters roll out/in (like an odometer) instead of
 * swapping instantly. Shares its roll mechanics with AnimatedBalance, so any
 * value that can be masked (e.g. behind a hide-balance toggle) animates the
 * same way the main balance does.
 */
export function AnimatedRollingText({
  text,
  variant = 'footnote',
  color,
  align = 'center',
  containerStyle,
  textStyle,
}: AnimatedRollingTextProps) {
  const [display, setDisplay] = useState(text);
  const prevRef = useRef(text);
  const charsRef = useRef<CharAnim[]>([]);

  useEffect(() => {
    const prev = prevRef.current;
    if (text === prev) return;
    prevRef.current = text;

    const [oldStr, newStr] = padToSameLength(prev, text);
    const chars = newStr.split('');

    while (charsRef.current.length < chars.length) {
      charsRef.current.push({ translateY: new Animated.Value(0), opacity: new Animated.Value(1) });
    }

    const changedIdx = chars
      .map((ch, i) => (ch !== oldStr[i] ? i : -1))
      .filter(i => i >= 0);

    if (changedIdx.length === 0) {
      setDisplay(newStr);
      return;
    }

    const rollOut = changedIdx.flatMap((i, order) => [
      Animated.timing(charsRef.current[i].opacity, { toValue: 0, duration: 140, delay: order * 18, useNativeDriver: false }),
      Animated.timing(charsRef.current[i].translateY, { toValue: -8, duration: 140, delay: order * 18, useNativeDriver: false }),
    ]);

    Animated.parallel(rollOut).start(() => {
      setDisplay(newStr);
      changedIdx.forEach(i => {
        charsRef.current[i].translateY.setValue(8);
        charsRef.current[i].opacity.setValue(0);
      });
      const rollIn = changedIdx.flatMap((i, order) => [
        Animated.timing(charsRef.current[i].opacity, { toValue: 1, duration: 160, delay: order * 18, useNativeDriver: false }),
        Animated.timing(charsRef.current[i].translateY, { toValue: 0, duration: 160, delay: order * 18, useNativeDriver: false }),
      ]);
      Animated.parallel(rollIn).start();
    });
  }, [text]);

  return (
    <View style={[{ flexDirection: 'row', justifyContent: align }, containerStyle]}>
      {/* eslint-disable-next-line react-hooks/refs -- reading the per-character Animated.Value nodes created in the effect, to bind them as this Text's style */}
      {display.split('').map((ch, i) => {
        const anim = charsRef.current[i];
        return (
          <Animated.Text
            key={i}
            style={[
              TextStyles[variant],
              { color },
              textStyle,
              anim && {
                opacity: anim.opacity,
                transform: [{ translateY: anim.translateY }],
              },
            ]}
          >
            {ch}
          </Animated.Text>
        );
      })}
    </View>
  );
}
