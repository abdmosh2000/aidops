// Plain-English messages for the error codes returned by the database
// functions (and the domain model). Shown to signed-in staff.

const MESSAGES = {
  NOT_AUTHENTICATED: 'Your session has ended. Sign in again.',
  FORBIDDEN: "Your role doesn't allow this action at this site.",
  NOT_FOUND: "This record doesn't exist or you don't have access to it.",
  VERSION_CONFLICT: 'Someone else updated this shipment. It has been reloaded. Check it and try again.',
  OPERATION_MISMATCH: 'This action was already sent with different values. Reload and try again.',
  INVALID_OPERATION_ID: 'Something went wrong preparing this action. Try again.',
  INVALID_QUANTITY: 'Enter whole numbers, zero or more, and not all zero.',
  INVALID_TIME: 'Check the time: it cannot be in the future or before the shipment was dispatched.',
  INVALID_ID: 'Something in this form is not valid. Reload and try again.',
  INVALID_LINE: 'One of the lines does not belong to this shipment.',
  INVALID_LOT: 'Choose a lot from this organisation.',
  INVALID_SITE: 'Choose two active sites from this organisation.',
  INVALID_SITE_OR_LOT: 'Choose a site and a lot from this organisation.',
  INVALID_REFERENCE: 'Enter a reference.',
  SAME_SITE: 'Origin and destination must be different sites.',
  NO_LINES: 'Add at least one line.',
  DUPLICATE_LINE: 'Each lot can appear only once.',
  DUPLICATE_REFERENCE: 'That reference is already used. Choose another.',
  ALREADY_DISPATCHED: 'This shipment has already been dispatched.',
  INSUFFICIENT_STOCK: 'Not enough usable stock at the origin for one of the lines.',
  LOT_EXPIRED: 'One of the lots has expired and cannot be dispatched.',
  NO_OPEN_LINE: 'There is nothing left to receive on this line.',
  OVER_RECEIPT: 'Accepted plus damaged is more than what is still awaiting a count.',
  EXCEEDS_OUTSTANDING: 'That is more than the unconfirmed quantity.',
  EXCEEDS_HOLD: 'That is more than the quantity on hold.',
  REASON_REQUIRED: 'Give a reason for this decision.',
  SELF_APPROVAL: 'You recorded a receipt on this shipment, so a different person must approve this decision.',
  RETURN_REQUIRED: 'This shipment has already moved. It needs a return, not a cancellation.',
  OPENING_EXISTS: 'Opening stock was already recorded for this site and lot.',
  UNIT_MISMATCH: 'That product already exists with a different unit.',
  UNKNOWN_COMMAND: 'Unknown action.',
  CANNOT_REMOVE_OWN_ADMIN: 'You cannot remove your own admin access.',
  NETWORK: "Couldn't reach the server. Your entry is kept. Retry when you're connected.",
  UNEXPECTED: 'Something unexpected went wrong. Try again.',
}

export function messageFor(code) {
  return MESSAGES[code] || MESSAGES.UNEXPECTED
}
