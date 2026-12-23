import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// modules/folio-tab-scroll. Expo Go lacks it: there the system bar looks for the list by itself.
const tabScroll = Platform.OS === 'ios' && parseInt(Platform.Version, 10) >= 26 ? requireOptionalNativeModule('FolioTabScroll') : null;

/** Has the system tab bar of iOS 26 minimize as this list (a ScrollView or a FlashList) scrolls. */
export function followWithTabBar(list) {
  const tag = tabScroll && list?.getScrollableNode?.();
  if (typeof tag === 'number') tabScroll.follow(tag).catch(() => {});
}
