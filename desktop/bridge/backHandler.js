/**
 * React Native's BackHandler, on Windows: Android's way back, asked for with Escape, with Alt and the left arrow or with the
 * button for it on the side of a mouse (desktop/bridge/device.js). The last one to have asked to be told answers first.
 */
const handlers = [];

/** Goes back a step. Returns whether there was anywhere to go. */
export function goBack() {
  for (let at = handlers.length - 1; at >= 0; at--) if (handlers[at]()) return true;
  return false;
}

const BackHandler = {
  exitApp() {},
  addEventListener(_event, handler) {
    handlers.push(handler);
    return { remove() { const at = handlers.lastIndexOf(handler); if (at >= 0) handlers.splice(at, 1); } };
  },
};
export default BackHandler;
