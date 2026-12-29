import { artworkSource } from '../components/Artwork.js';

/**
 * Whether Now Playing shows its cover edge to edge, as the iPhone lock screen does: on a phone in portrait (not the
 * split layout of tablets and landscape), with the ambient player on, for a recording that has a cover. Stations,
 * the video player and Reduce Transparency keep the framed cover.
 */
export function isImmersive({ track, ambient, solidSurfaces, layout, videoMode = false }) {
  return Boolean(track) && track.kind !== 'station' && !videoMode && ambient !== false && !solidSurfaces
    && !layout.splitPlayer && !layout.wide && !layout.shortLandscape && Boolean(artworkSource(track, 120));
}

/** Whether it fills the window of a computer (WholeCover): the same songs, where the window has its columns (DeskPlayer). */
export function fillsWindow({ track, ambient, solidSurfaces, layout, videoMode = false }) {
  return Boolean(track) && track.kind !== 'station' && !videoMode && ambient !== false && !solidSurfaces && layout.deskPlayer && Boolean(artworkSource(track, 120));
}
