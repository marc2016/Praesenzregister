import React from 'react';
import { ICONS } from '../../shared/icons.js';

// Material Design Icon als Inline-SVG; Größe folgt der Schriftgröße, Farbe der Textfarbe.
export default function Icon({ name, titel, className = '', groesse = '1em' }) {
  return (
    <svg className={`mdi ${className}`} viewBox="0 0 24 24" width={groesse} height={groesse}
      role={titel ? 'img' : undefined} aria-label={titel} aria-hidden={titel ? undefined : true} focusable="false">
      <path d={ICONS[name]} fill="currentColor" />
    </svg>
  );
}
