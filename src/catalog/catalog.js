export const tracks = [
  { id: 'gold', title: 'Gold Hour', artist: 'Folio Studio', genre: 'Warm ambient', color: '#D98054', ink: '#462434', source: require('../../assets/audio/gold.wav') },
  { id: 'blue', title: 'Blue Static', artist: 'Folio Studio', genre: 'Downtempo', color: '#A7ABC9', ink: '#252950', source: require('../../assets/audio/blue.wav') },
  { id: 'glass', title: 'Glass Orchard', artist: 'Folio Studio', genre: 'Minimal keys', color: '#C1C58E', ink: '#3C442F', source: require('../../assets/audio/glass.wav') },
  { id: 'violet', title: 'Violet Lines', artist: 'Folio Studio', genre: 'Soft electronic', color: '#BCA0B8', ink: '#442742', source: require('../../assets/audio/violet.wav') },
  { id: 'coast', title: 'Coast Signal', artist: 'Folio Studio', genre: 'Downtempo', color: '#89AFA8', ink: '#23433F', source: require('../../assets/audio/coast.wav') },
  { id: 'paper', title: 'Paper Moons', artist: 'Folio Studio', genre: 'Warm ambient', color: '#E6B86D', ink: '#503822', source: require('../../assets/audio/paper.wav') },
];

export const musicLicenseUrl = 'https://creativecommons.org/licenses/by/4.0/';
const completeCollectionCover = require('../../assets/artwork/complete-collection-kevin-macleod.jpg');

export const includedTracks = [
  {
    id: 'cc-dream-culture', title: 'Dream Culture', artist: 'Kevin MacLeod', genre: 'Downtempo', duration: 214,
    color: '#803EA4', ink: '#2B174F', source: require('../../assets/audio/dream-culture.mp3'),
    artworkAsset: completeCollectionCover, album: 'Complete Collection (Creative Commons)',
    isrc: 'USUAN1300046', creditUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1300046',
  },
  {
    id: 'cc-floating-cities', title: 'Floating Cities', artist: 'Kevin MacLeod', genre: 'Ambient', duration: 184,
    color: '#347CBE', ink: '#132C5B', source: require('../../assets/audio/floating-cities.mp3'),
    artworkAsset: completeCollectionCover, album: 'Complete Collection (Creative Commons)',
    isrc: 'USUAN1600018', creditUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600018',
  },
  {
    id: 'cc-as-i-figure', title: 'As I Figure', artist: 'Kevin MacLeod', genre: 'Jazz', duration: 217,
    color: '#B85732', ink: '#3B182B', source: require('../../assets/audio/as-i-figure.mp3'),
    artworkAsset: require('../../assets/artwork/as-i-figure-embedded.jpg'), album: 'Latin Sounds',
    isrc: 'USUAN1100323', creditUrl: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100323',
  },
];

export function formatTime(value) {
  'worklet';
  const seconds = Number.isFinite(value) ? Math.floor(Math.max(0, value)) : 0;
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
