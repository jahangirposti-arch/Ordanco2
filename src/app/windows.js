/**
 * What the program for Windows does for the app (desktop/preload.cjs), or null on a phone.
 * @typedef {{ startsWithWindows: boolean, keepRunning: boolean, discOnMinimize: boolean, installed: boolean }} WindowsOptions
 * @type {{ nowPlaying: (state: { title: string, artist: string, playing: boolean, canSkip: boolean }) => Promise<void>,
 *   appearance: (colours: { ink: string, paper: string, day: boolean }) => Promise<void>, options: () => Promise<WindowsOptions>,
 *   take: (file: File) => Promise<any[]>, pickFolder: () => Promise<any[] | null>, files: { read: (uri: string, encoding: string) => Promise<string> },
 *   fullScreen: (on?: boolean) => Promise<boolean>, room: (on: boolean) => Promise<void>,
 *   disc: { open: () => Promise<void>, close: () => Promise<void>, isOpen: () => Promise<boolean>, tell: (state: object) => Promise<void>, time: (time: object) => Promise<void>,
 *     onOpen: (listener: (open: boolean) => void) => () => void, onAsk: (listener: (what: string, value: number) => void) => () => void },
 *   setOption: (name: string, on: boolean) => Promise<void>, onCommand: (listener: (command: string) => void) => () => void,
 *   sync: { status: () => Promise<any>, open: () => Promise<any>, close: () => Promise<void>, changed: (what: 'lists' | 'heard') => Promise<void>,
 *     answer: (id: number, error: string | null, result?: object) => Promise<void>, forget: () => Promise<any>, remove: (id: string) => Promise<any>, startOver: () => Promise<void>,
 *     onAsk: (listener: (id: number, what: string, payload: any) => void) => () => void, onStatus: (listener: (status: any) => void) => () => void } } | null}
 */
export const windows = /** @type {any} */ (globalThis).ondarco ?? null;
