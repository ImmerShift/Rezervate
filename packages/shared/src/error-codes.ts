/** Stable codes that the server returns. The screens translate them. */
export const ERROR_CODES = {
  notFound: 'NOT_FOUND',
  validationFailed: 'VALIDATION_FAILED',
  internal: 'INTERNAL_ERROR',
  valueUnreadable: 'VALUE_UNREADABLE',
  // Staff sign in (section 26.10).
  loginFailed: 'LOGIN_FAILED',
  tooManyAttempts: 'TOO_MANY_ATTEMPTS',
  unauthenticated: 'UNAUTHENTICATED',
  forbidden: 'FORBIDDEN',
  codeWrong: 'CODE_WRONG',
  codeExpired: 'CODE_EXPIRED',
  stateNotAllowed: 'STATE_NOT_ALLOWED',
  linkInvalid: 'LINK_INVALID',
  passwordWeak: 'PASSWORD_WEAK',
  emailInUse: 'EMAIL_IN_USE',
  lastOwner: 'LAST_OWNER',
  emailWait: 'EMAIL_WAIT',
  // Staff accounts, not yet in section 26.10.
  passwordChangeRequired: 'PASSWORD_CHANGE_REQUIRED',
  passwordUnchanged: 'PASSWORD_UNCHANGED',
  // Hotel setup (7.11, 24.11).
  setupIncomplete: 'SETUP_INCOMPLETE',
  versionConflict: 'VERSION_CONFLICT',
  codeInUse: 'CODE_IN_USE',
  supportContactMissing: 'SUPPORT_CONTACT_MISSING',
  fileTooLarge: 'FILE_TOO_LARGE',
  fileTypeNotAllowed: 'FILE_TYPE_NOT_ALLOWED',
  termsNotAccepted: 'TERMS_NOT_ACCEPTED',
  domainInUse: 'DOMAIN_IN_USE',
  domainNotPointed: 'DOMAIN_NOT_POINTED',
  // Rooms and closed dates (6.10).
  typeInUse: 'TYPE_IN_USE',
  roomInUse: 'ROOM_IN_USE',
  uniqueTypeHasRoom: 'UNIQUE_TYPE_HAS_ROOM',
  roomTaken: 'ROOM_TAKEN',
  linkClash: 'LINK_CLASH',
  // The website scan, not yet in the SRS.
  siteUnreadable: 'SITE_UNREADABLE',
  siteParked: 'SITE_PARKED',
  siteBlocked: 'SITE_BLOCKED',
} as const;
