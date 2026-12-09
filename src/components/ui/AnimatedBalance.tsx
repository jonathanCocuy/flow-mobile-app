import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, View, ViewStyle } from 'react-native';
import { TextStyles } from '@/constants/Typography';

interface CharAnim {
  translateY: Animated.Value;
  opacity: Animated.Value;
}

interface AnimatedBalanceProps {
  value: number;
  formatter: (value: number) => string;
  variant?: keyof typeof TextStyles;
  color: string;
  upColor: string;
  downColor: string;
  align?: ViewStyle['justifyContent'];
  containerStyle?: StyleProp<ViewStyle>;
}

function padToSameLength(a: string, b: string): [string, string] {
  const len = Math.max(a.length, b.length);
  return [a.padStart(len, ' '), b.padStart(len, ' ')];
}

/**
 * Renders a currency value as individually-animated characters: changed
 * digits roll out/in (like an odometer) while the whole number briefly
 * flashes income/expense color depending on whether the value went up or
 * down. Falls back to a plain re-render for the very first value.
 */
export function AnimatedBalance({
  value,
  formatter,
  variant = 'displayMedium',
  color,
  upColor,
  downColor,
  align = 'center',
  containerStyle,
}: AnimatedBalanceProps) {
  const [display, setDisplay] = useState(() => formatter(value));
  const [direction, setDirection] = useState<1 | -1>(1);
  const prevValueRef = useRef(value);
  const charsRef = useRef<CharAnim[]>([]);
  const colorAnim = useRef(new Animated.Value(0)).current;
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    const prev = prevValueRef.current;
    if (value === prev) return;
    prevValueRef.current = value;
    setDirection(value > prev ? 1 : -1);

    const [oldStr, newStr] = padToSameLength(formatter(prev), formatter(value));
    const chars = newStr.split('');

    while (charsRef.current.length < chars.length) {
      charsRef.current.push({ translateY: new Animated.Value(0), opacity: new Animated.Value(1) });
    }

    const changedIdx = chars
      .map((ch, i) => (ch !== oldStr[i] ? i : -1))
      .filter(i => i >= 0);

    // The very first value this component ever receives is the initial load
    // settling in (e.g. 0 -> the real balance), not an actual income/expense
    // change, so it rolls the digits without flashing green/red.
    if (hasLoadedRef.current) {
      Animated.sequence([
        Animated.timing(colorAnim, { toValue: 1, duration: 120, useNativeDriver: false }),
        Animated.timing(colorAnim, { toValue: 0, duration: 450, delay: 250, useNativeDriver: false }),
      ]).start();
    }
    hasLoadedRef.current = true;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- colorAnim is a stable ref; formatter is expected to be stable
  }, [value]);

  // eslint-disable-next-line react-hooks/refs -- RN Animated.Value is an imperative node meant to be read via interpolate() at render time
  const animatedColor = colorAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [color, direction === 1 ? upColor : downColor],
  });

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
              { color: animatedColor, fontVariant: ['tabular-nums'] },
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
