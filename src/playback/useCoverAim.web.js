import { useQuery } from '@tanstack/react-query';
import { artworkSource } from '../components/Artwork.js';
import { aimSide, coverAim, rowsOfInterest } from '../components/coverAim.js';
import { isVideoStill } from '../library/videoThumbnails.js';

// A small copy says enough, and the picture does not wait longer than this for it.
const small = 120;
const patience = 1500;

async function look(uri) {
  const response = await fetch(uri, { signal: AbortSignal.timeout(patience) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const bitmap = await createImageBitmap(await response.blob());
  const ratio = bitmap.width / bitmap.height;
  const pen = new OffscreenCanvas(aimSide, aimSide).getContext('2d', { willReadFrequently: true });
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(bitmap, 0, 0, aimSide, aimSide);
  bitmap.close();
  return { ratio, rows: rowsOfInterest(pen.getImageData(0, 0, aimSide, aimSide).data) };
}

/**
 * Which part of the cover of a song is seen in a place of `width` by `height` that it fills, from 0 (its top) to 1 (its foot): the one with
 * the faces and the detail over the controls (coverAim.js). A still of a video, as wide as a window, is seen by its middle. Null while it is not known.
 */
export function useCoverAim(track, width, height) {
  const source = track && !isVideoStill(track.artworkUrl) ? artworkSource(track, small) : null;
  const uri = typeof source === 'object' ? source?.uri : undefined;
  const { data, isPending } = useQuery({ queryKey: ['cover-aim', uri], enabled: Boolean(uri), queryFn: () => look(uri),
    staleTime: Infinity, gcTime: 30 * 60_000, retry: false, networkMode: 'always' });
  if (!uri) return .5;
  if (isPending) return null;
  return data ? coverAim(data.rows, height / width * data.ratio) : .5;
}
