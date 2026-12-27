/**
 * What covers the whole app in a window of its own, by how it is closed. An iPhone shows one of them at a time: the player, when it
 * comes by itself because a song only has its video, waits for the one before to have gone, or it would never be seen.
 */
/** @type {((then: () => void) => void) | null} */
let leave = null;

/**
 * Says how to close what covers the app: `close` gets what to do once it has gone. Gives how to say that it no longer does.
 * @param {(then: () => void) => void} close
 */
export function covering(close) {
  leave = close;
  return () => { if (leave === close) leave = null; };
}

/** Does something with nothing over the app, now or once what covers it has gone. @param {() => void} then */
export function uncovered(then) {
  if (leave) leave(then);
  else then();
}
