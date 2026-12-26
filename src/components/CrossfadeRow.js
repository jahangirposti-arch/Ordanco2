import React from 'react';
import { SliderRow } from './SliderRow.js';

// The most seconds a crossfade lasts.
const longest = 12;
const say = seconds => (seconds ? `${seconds} s` : 'No');

/** How long the songs overlap: the same control in the settings and in the player. */
export function CrossfadeRow({ value, onChange, disabled = false }) {
  return <SliderRow label="Fundido entre canciones" hint="La canción que acaba baja mientras la siguiente empieza a sonar" value={value} max={longest} say={say}
    onChange={onChange} disabled={disabled} />;
}
