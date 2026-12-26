import React from 'react';
import { useFolioTheme } from '../theme/appearance.js';
import { IconButton } from './Controls.js';

/** From night to day and back, with the icon of where it goes. */
export function ThemeToggle({ onChange, disabled, tint }) {
  const { scheme } = useFolioTheme();
  const isLight = scheme === 'light';
  return <IconButton icon={isLight ? 'moon' : 'sun'} iconSize={20} label={isLight ? 'Activar modo oscuro' : 'Activar modo claro'} tint={tint}
    disabled={disabled} onPress={() => onChange(isLight ? 'dark' : 'light')} />;
}
