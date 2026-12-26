import { windows } from './windows.js';

/**
 * React Native's Share, on Windows. A computer has nothing like the sheet of a phone that is any use to a song: a text is copied,
 * to be pasted wherever it is going, and a file is saved where the listener says.
 */
const Share = {
  sharedAction: 'sharedAction',
  dismissedAction: 'dismissedAction',
  copiedAction: 'copiedAction',
  async share({ message, url, title }) {
    if (url?.startsWith('app:')) {
      const name = decodeURIComponent(url.split('/').at(-1)) || title;
      return { action: await windows.saveAs(url, name) ? Share.sharedAction : Share.dismissedAction };
    }
    await windows.copyText(message ?? url ?? '');
    return { action: Share.copiedAction };
  },
};
export default Share;
