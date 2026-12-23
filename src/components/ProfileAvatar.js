import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { profilePhotoUri } from '../library/musicFiles.js';
import { brand, fonts } from '../theme/tokens.js';

// The logo's teal, lifted at the top and deepened below, lit off-centre; the initial is set in its cream.
const tide = ['#2E6F69', brand.teal, '#061717'];

/** The listener's photo when they chose one, otherwise the initial of their name in serif italic on the logo's teal. */
export function ProfileAvatar({ profile, size = 64 }) {
  const initial = profile.name ? Array.from(profile.name)[0].toUpperCase() : '';
  return (
    <View accessible={false} style={[ui.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      {/* A cream rim keeps the teal disc apart from the teal of the dark theme. */}
      {profile.photo ? <Image source={{ uri: profilePhotoUri(profile.photo) }} contentFit="cover" style={StyleSheet.absoluteFill} /> : <>
        <LinearGradient colors={tide} start={{ x: 0.15, y: 0.1 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={[ui.glow, { width: size * .7, height: size * .7, borderRadius: size, top: size * .08, left: size * .1 }]} />
        {initial ? <Text style={[ui.initial, { fontSize: Math.round(size * .5), lineHeight: Math.round(size * .6) }]}>{initial}</Text>
          : <Feather name="user" size={Math.round(size * .42)} color={brand.cream} />}
      </>}
    </View>
  );
}

const ui = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(243, 238, 230, .28)' },
  glow: { position: 'absolute', backgroundColor: brand.cream, opacity: .12 },
  initial: { fontFamily: fonts.displayItalic, fontWeight: 'normal', color: brand.cream },
});
