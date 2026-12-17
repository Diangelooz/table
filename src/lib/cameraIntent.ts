/**
 * The + button arms the camera for the next composer mount. A page reload, a
 * restored tab or a back navigation never arms it, so those land on the feed
 * instead of jumping straight into the lens.
 */
let armedUntil = 0;

/** Short window so React StrictMode's double mount sees the same intent. */
export function armCamera() {
  armedUntil = Date.now() + 2000;
}

export function cameraArmed() {
  return Date.now() < armedUntil;
}
