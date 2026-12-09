import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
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
  masked?: boolean;
  maskChar?: string;
  maskLength?: number;
}

function padToSameLength(a: string, b: string): [string, string] {
  const len = Math.max(a.length, b.length);
  return [a.padStart(len, ' '), b.padStart(len, ' ')];
}

/**
 * Renders a currency value as individually-animated characters: changed
 * digits roll out/in (like an odometer) while the whole number briefly
 * flashes income/expense color depending on whether the value went up or
 * down. The very first value (e.g. the initial load settling in) still
 * rolls, but with no color flash.
 *
 * `masked` swaps the whole display for a row of `maskChar` (a hide-balance
 * toggle). That transition cross-fades the block as a unit instead of
 * rolling per character — digits and a dot mask aren't the "same" value
 * shifting, so diffing them character-by-character only produces glitches.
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
  masked = false,
  maskChar = '•',
  maskLength = 6,
}: AnimatedBalanceProps) {
  const realText = formatter(value);
  const maskText = maskChar.repeat(maskLength);

  const [display, setDisplay] = useState(masked ? maskText : realText);
  const [direction, setDirection] = useState<1 | -1>(1);
  const prevValueRef = useRef(value);
  const prevRealTextRef = useRef(realText);
  const prevMaskedRef = useRef(masked);
  const charsRef = useRef<CharAnim[]>([]);
  const colorAnim = useRef(new Animated.Value(0)).current;
  // eslint-disable-next-line react-hooks/refs -- stable Animated.Value created once; .current is the ref's own escape hatch for imperative values
  const maskFade = useRef(new Animated.Value(1)).current;
  const hasLoadedRef = useRef(false);

  // Color flash only for genuine value changes — masking/unmasking never
  // flashes green/red, since nothing actually went up or down.
  useEffect(() => {
    const prev = prevValueRef.current;
    if (value === prev) return;
    prevValueRef.current = value;
    setDirection(value > prev ? 1 : -1);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- colorAnim is a stable ref
  }, [value]);

  // Digit roll for real amount changes only. While masked, the amount
  // behind the dots can still change silently (no visible roll needed).
  useEffect(() => {
    const prev = prevRealTextRef.current;
    if (realText === prev) return;
    prevRealTextRef.current = realText;
    if (masked) return;

    const [oldStr, newStr] = padToSameLength(prev, realText);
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
  }, [realText, masked]);

  // Mask toggle: fade the whole block out, swap its content while
  // invisible, then fade it back in — a clean cross-fade, not a per-char
  // roll, so switching between digits and dots never looks glitchy.
  useEffect(() => {
    if (masked === prevMaskedRef.current) return;
    prevMaskedRef.current = masked;

    Animated.timing(maskFade, { toValue: 0, duration: 120, useNativeDriver: false }).start(() => {
      const next = masked ? maskText : realText;
      setDisplay(next);
      charsRef.current.forEach(c => {
        c.opacity.setValue(1);
        c.translateY.setValue(0);
      });
      Animated.timing(maskFade, { toValue: 1, duration: 160, useNativeDriver: false }).start();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- maskText/realText are derived fresh each render from masked's own source values
  }, [masked]);

  // eslint-disable-next-line react-hooks/refs -- RN Animated.Value is an imperative node meant to be read via interpolate() at render time
  const animatedColor = colorAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [color, direction === 1 ? upColor : downColor],
  });

  return (
    <Animated.View style={[{ flexDirection: 'row', justifyContent: align, opacity: maskFade }, containerStyle]}>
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
    </Animated.View>
  );
}
