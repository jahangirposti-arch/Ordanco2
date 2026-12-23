import AsyncStorage from '@react-native-async-storage/async-storage';
import { openDatabaseAsync } from 'expo-sqlite';
import { createLibraryRepository } from './sqliteLibrary.js';

const repository = createLibraryRepository(() => openDatabaseAsync('velason-library.db', { useNewConnection: true }), AsyncStorage);
export const {
  load: loadDeviceLibrary, save: saveDeviceLibrary, rememberMusicEntities, getMusicEntity,
  getMusicEntities, getArtistCatalog, getVideoMatch, saveVideoMatch, removeVideoMatch, clearDeviceCatalogCache,
} = repository;
