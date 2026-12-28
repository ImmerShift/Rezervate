// Shared parts of the screens. Words come in as properties, from @rezervate/i18n.

export { Avatar, initials } from './avatar.tsx';
export { Button, type ButtonKind, buttonClass } from './button.tsx';
export { Card, Note } from './card.tsx';
export { contrastRatio, isHexColor, MIN_CONTRAST, textOn } from './contrast.ts';
export { Dialog, SidePanel } from './dialog.tsx';
export { PasswordField, SelectField, TextAreaField, TextField } from './field.tsx';
export { GuestFrame } from './guest-frame.tsx';
export { Icon } from './icon.tsx';
export { type MenuGroupKey, type MenuKey, STAFF_MENU } from './menu.ts';
export { QrCode } from './qr-code.tsx';
export { qrSvgData } from './qr-data.ts';
export { StaffFrame, type StaffFrameWords } from './staff-frame.tsx';
export { Empty, Failed, Loading, type StateWords } from './states.tsx';
export { StatusLabel, type StatusTone } from './status.tsx';
export { type Column, Table } from './table.tsx';
export { type Tab, Tabs } from './tabs.tsx';
export { DEFAULT_ACTION_COLOR, type HotelLook, hotelLookVariables } from './theme.ts';
export { NO_ANSWER_AFTER_MS, WAIT_SIGN_AFTER_MS, waitPhase } from './wait.ts';
