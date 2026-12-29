import { useQuery } from '@tanstack/react-query';
import { deezerHome } from '../catalog/providers/deezer.js';
import { loadKnown, rememberYouTubeTracks } from '../catalog/providers/youtubeMusic.js';
import { withReserve } from '../catalog/reserve.js';
import { catalogHealth } from '../services/youtubeHealth.js';
import { getCharts, getMoods, getMusicHome, getNewReleases } from '../services/youtubeMusic.js';

const halfHour = 30 * 60_000;
// Home is kept on the device (src/app/queryPersistence.js): within two hours, opening the app asks YouTube nothing.
const twoHours = 4 * halfHour;
// What came from the reserve is changed for the real one as soon as it can be.
const fiveMinutes = halfHour / 6;
const patience = 8000;

/** Songs shown on Home are remembered, so a restored queue or favourite keeps its details, and shown with the covers they are known by. */
async function remember(shelves) {
  await loadKnown();
  return shelves.map(shelf => ({ ...shelf, entries: rememberYouTubeTracks(shelf.entries) }));
}

/** The Home of YouTube Music and, while it does not answer, what everybody listens to on Deezer. */
async function readHome(signal) {
  const page = await withReserve(() => getMusicHome(null, { signal }), async () => {
    const shelves = await deezerHome({ signal });
    return shelves.length ? { chips: [], shelves, reserve: true } : null;
  }, { health: catalogHealth, signal, patience });
  return { ...page, shelves: await remember(page.shelves) };
}

/**
 * YouTube Music's own Home, as Spotify's: its shelves (quick picks, trending songs, new releases), its mood
 * chips and, for a chosen chip, that mood's playlists; plus new albums and singles, the charts and the moods
 * and genres. Everything is cached for two hours, kept on the device, and shared by every screen that asks.
 */
export function useYouTubeMusicFeed({ chip = null, enabled = true, general = true } = {}) {
  const home = useQuery({ queryKey: ['ytm-home', 'all'], enabled, staleTime: query => (query.state.data?.reserve ? fiveMinutes : twoHours),
    queryFn: ({ signal }) => readHome(signal) });
  const mood = useQuery({ queryKey: ['ytm-home', chip], enabled: enabled && Boolean(chip), staleTime: twoHours,
    queryFn: async ({ signal }) => remember((await getMusicHome(chip, { signal })).shelves) });
  // New releases, charts and moods are for everyone: once Home knows the listener, it does not ask for them.
  const releases = useQuery({ queryKey: ['ytm-releases'], enabled: enabled && general, staleTime: twoHours,
    queryFn: async ({ signal }) => remember(await getNewReleases({ signal })) });
  const charts = useQuery({ queryKey: ['ytm-charts'], enabled: enabled && general, staleTime: twoHours,
    queryFn: async ({ signal }) => remember(await getCharts({ signal })) });
  const moods = useQuery({ queryKey: ['ytm-moods'], enabled: enabled && general, staleTime: 6 * halfHour, queryFn: ({ signal }) => getMoods({ signal }) });
  const current = chip ? mood : home;
  return {
    chips: home.data?.chips ?? [],
    shelves: chip ? mood.data ?? [] : home.data?.shelves ?? [],
    releases: releases.data ?? [],
    charts: charts.data ?? [],
    moods: moods.data ?? [],
    // Its shelves are of the reserve.
    reserve: !chip && Boolean(home.data?.reserve),
    loading: current.isPending && enabled,
    failed: current.isError,
    retry: () => { current.refetch(); if (general) { releases.refetch(); charts.refetch(); moods.refetch(); } },
  };
}

/**
 * The shelves of the genre chips that match what the listener plays most: one request per genre, cached like Home
 * and shared with the chip itself.
 * @param {{ chip: { title: string, params: string }, genre: string }[]} picks
 */
export function useGenreShelves(picks, enabled = true) {
  const first = picks[0]?.chip.params ?? null;
  const second = picks[1]?.chip.params ?? null;
  const one = useQuery({ queryKey: ['ytm-home', first], enabled: enabled && Boolean(first), staleTime: twoHours,
    queryFn: async ({ signal }) => remember((await getMusicHome(first, { signal })).shelves) });
  const two = useQuery({ queryKey: ['ytm-home', second], enabled: enabled && Boolean(second), staleTime: twoHours,
    queryFn: async ({ signal }) => remember((await getMusicHome(second, { signal })).shelves) });
  return [one, two].flatMap((query, index) => picks[index] && query.data?.length
    ? [{ genre: picks[index].chip.title, shelves: query.data.filter(shelf => shelf.entries.length >= 3).slice(0, 2) }] : []);
}
