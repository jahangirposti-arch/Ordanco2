import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { profilePhotoUri } from '../library/musicFiles.js';
import { useFolioTheme } from '../theme/appearance.js';
import { alpha, fonts } from '../theme/tokens.js';

/** The listener's photo when they chose one, otherwise the initial of their name in serif italic on the sea of the theme. */
export function ProfileAvatar({ profile, size = 64 }) {
  const { color } = useFolioTheme();
  const initial = profile.name ? Array.from(profile.name)[0].toUpperCase() : '';
  return (
    <View accessible={false} style={[ui.avatar, { width: size, height: size, borderRadius: size / 2, borderColor: alpha(color.seaInk, .28) }]}>
      {/* The rim keeps the disc apart from a page of the same colour. */}
      {profile.photo ? <Image source={{ uri: profilePhotoUri(profile.photo) }} contentFit="cover" style={StyleSheet.absoluteFill} /> : <>
        <LinearGradient colors={/** @type {[string, string, string]} */ (color.sea)} start={{ x: 0.15, y: 0.1 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
        {initial ? <Text style={[ui.initial, { color: color.seaInk, fontSize: Math.round(size * .5), lineHeight: Math.round(size * .6) }]}>{initial}</Text>
          : <Feather name="user" size={Math.round(size * .42)} color={color.seaInk} />}
      </>}
    </View>
  );
}

const ui = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  initial: { fontFamily: fonts.displayItalic, fontWeight: 'normal' },
});
