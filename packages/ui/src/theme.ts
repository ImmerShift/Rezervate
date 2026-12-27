// The look of one hotel on its guest pages. The hotel settings fill it (build file 03).

import { darkenToRead, isHexColor, textOn } from './contrast.ts';

export const DEFAULT_ACTION_COLOR = '#2a5adb';

/** Backgrounds that carry links: page, card and note. */
export const LINK_BACKGROUNDS = ['#ffffff', '#f1f1f2', '#eaf3f9'] as const;

/** A font name holds letters, digits and spaces only, so it cannot change other style rules. */
const FONT_NAME = /^[A-Za-z0-9 ]{1,60}$/;

export interface HotelLook {
  color?: string | undefined;
  font?: string | undefined;
}

export interface LookVariables {
  '--color-action': string;
  '--color-on-action': string;
  '--color-link': string;
  '--font-sans'?: string;
}

/** A value that is not a color or a font name is ignored. The standard look shows instead. */
export function hotelLookVariables(look: HotelLook): LookVariables {
  const action = isHexColor(look.color) ? look.color.toLowerCase() : DEFAULT_ACTION_COLOR;
  const variables: LookVariables = {
    '--color-action': action,
    '--color-on-action': textOn(action),
    '--color-link': darkenToRead(action, LINK_BACKGROUNDS),
  };
  if (look.font !== undefined && FONT_NAME.test(look.font)) {
    variables['--font-sans'] = `"${look.font}", "Sora", ui-sans-serif, system-ui, sans-serif`;
  }
  return variables;
}
