/**
 * What only the program for Windows has: its bar, its table, the record of what sounds, the orders and what a mouse and a keyboard
 * can do. All of it is in index.web.js; on a phone there is nothing here, and nothing of it is packed.
 */
/** @returns {any} */
const nothing = () => null;

export const DeskStrip = nothing;
export const DeskTable = nothing;
export const DeskSidebar = nothing;
export const DeskPanel = nothing;
export const DeskTools = nothing;
export const DeskSettings = nothing;
export const OutputSetting = nothing;
export const SongColumns = nothing;
export const inOrder = nothing;
export const movedIds = nothing;
export const pick = nothing;
export const songRow = nothing;
export const songWithKeys = nothing;
export const songsOfPage = nothing;
export const useDeskColour = nothing;
const usual = Object.freeze({ side: 0, folded: false, click: 'play', songSort: '' });
/** @returns {any} */
export const useDesk = () => usual;
export const deskStore = Object.freeze({ get: () => usual, set() {}, subscribe: () => () => {} });
const still = Object.freeze({ canBack: false, canForward: false, step: () => false });
/** @returns {any} */
export const useTrail = () => still;
export const toggleStage = nothing;
export const closeStage = nothing;
