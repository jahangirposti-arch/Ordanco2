/**
 * What the program for Windows does for the app (desktop/preload.cjs), or null on a phone.
 * @typedef {{ startsWithWindows: boolean, keepRunning: boolean, installed: boolean }} WindowsOptions
 * @type {{ nowPlaying: (state: { title: string, artist: string, playing: boolean, canSkip: boolean }) => Promise<void>,
 *   appearance: (colours: { ink: string, paper: string }) => Promise<void>, options: () => Promise<WindowsOptions>,
 *   setOption: (name: string, on: boolean) => Promise<void>, onCommand: (listener: (command: string) => void) => () => void,
 *   sync: { status: () => Promise<any>, open: () => Promise<any>, close: () => Promise<void>, changed: (what: 'lists' | 'heard') => Promise<void>,
 *     answer: (id: number, error: string | null, result?: object) => Promise<void>, forget: () => Promise<any>, startOver: () => Promise<void>,
 *     onAsk: (listener: (id: number, what: string, payload: any) => void) => () => void, onStatus: (listener: (status: any) => void) => () => void } } | null}
 */
export const windows = /** @type {any} */ (globalThis).ondarco ?? null;
