import React from 'react';
import { useFolioTheme } from '../theme/appearance.js';
import { IconButton } from './Controls.js';

/** From night to day and back to the same night, with the icon of where it goes. */
export function ThemeToggle({ onChange, disabled, tint }) {
  const { appScheme, nightTheme } = useFolioTheme();
  const isLight = appScheme === 'light';
  return <IconButton icon={isLight ? 'moon' : 'sun'} iconSize={20} label={isLight ? 'Activar modo oscuro' : 'Activar modo claro'} tint={tint}
    disabled={disabled} onPress={() => (isLight ? onChange(nightTheme) : onChange('light', appScheme))} />;
}
