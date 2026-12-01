import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// Same Lucide PiggyBank paths used in the app icon — white on the dark bg,
// matching the native splash-icon.png so the handoff is seamless.
function PiggyBankIcon({ size = 72 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#ffffff"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2h0V5z" />
      <Path d="M7 14h.01" />
      <Path d="M9 5v2" />
      <Path d="M15 5v2" />
    </Svg>
  );
}

function PulsingDot({ delay }: { delay: number }) {
  const [opacity] = useState(() => new Animated.Value(0.25));

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true, easing: Easing.out(Easing.quad) }),
        Animated.timing(opacity, { toValue: 0.25, duration: 400, useNativeDriver: true, easing: Easing.in(Easing.quad) }),
        Animated.delay(600 - delay),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [delay, opacity]);

  return <Animated.View style={[styles.dot, { opacity }]} />;
}

export function SplashView() {
  const [iconScale]   = useState(() => new Animated.Value(0.75));
  const [iconOpacity] = useState(() => new Animated.Value(0));
  const [textOpacity] = useState(() => new Animated.Value(0));
  const [glowOpacity] = useState(() => new Animated.Value(0));
  const [dotsVisible, setDotsVisible] = useState(false);

  useEffect(() => {
    Animated.sequence([
      // Icon fades + scales in
      Animated.parallel([
        Animated.spring(iconScale,   { toValue: 1, useNativeDriver: true, tension: 60, friction: 8 }),
        Animated.timing(iconOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.timing(glowOpacity, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
      // Brand text
      Animated.timing(textOpacity, { toValue: 1, duration: 280, useNativeDriver: true }),
    ]).start(() => setDotsVisible(true));
  }, [iconScale, iconOpacity, textOpacity, glowOpacity]);

  return (
    <View style={styles.root}>
      {/* Ambient orbs */}
      <View style={styles.orb1} />
      <View style={styles.orb2} />
      <View style={styles.orb3} />

      {/* Icon */}
      <Animated.View style={[styles.iconWrap, { opacity: iconOpacity, transform: [{ scale: iconScale }] }]}>
        {/* Soft radial glow behind icon */}
        <Animated.View style={[styles.glow, { opacity: glowOpacity }]} />
        <PiggyBankIcon size={68} />
      </Animated.View>

      {/* Brand */}
      <Animated.View style={[styles.textBlock, { opacity: textOpacity }]}>
        <Animated.Text style={styles.brand}>FlowX</Animated.Text>
        <Animated.Text style={styles.tagline}>Your finances, beautifully simple.</Animated.Text>
      </Animated.View>

      {/* Loading dots */}
      <View style={styles.dotsRow}>
        {dotsVisible && (
          <>
            <PulsingDot delay={0} />
            <PulsingDot delay={180} />
            <PulsingDot delay={360} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#09090b',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Ambient colour blobs
  orb1: {
    position: 'absolute', top: -60, right: -50,
    width: 280, height: 280, borderRadius: 140,
    backgroundColor: '#10b981', opacity: 0.12,
  },
  orb2: {
    position: 'absolute', bottom: 100, left: -90,
    width: 240, height: 240, borderRadius: 120,
    backgroundColor: '#3b82f6', opacity: 0.10,
  },
  orb3: {
    position: 'absolute', top: '40%', right: -20,
    width: 130, height: 130, borderRadius: 65,
    backgroundColor: '#f43f5e', opacity: 0.07,
  },

  iconWrap: {
    width: 108,
    height: 108,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },

  // Soft circular glow that sits behind the icon
  glow: {
    position: 'absolute',
    width: 108, height: 108,
    borderRadius: 54,
    backgroundColor: 'rgba(255,255,255,0.06)',
    shadowColor: '#fff',
    shadowOpacity: 0.18,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },

  textBlock: {
    alignItems: 'center',
    gap: 8,
  },
  brand: {
    color: '#ffffff',
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  tagline: {
    color: 'rgba(255,255,255,0.38)',
    fontSize: 13.5,
    letterSpacing: 0.15,
  },

  // Pulsing loading dots
  dotsRow: {
    position: 'absolute',
    bottom: 72,
    flexDirection: 'row',
    gap: 8,
    height: 20,
    alignItems: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
});
