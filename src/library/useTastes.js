import { useEffect, useReducer, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getDeezerPopularArtists, getDeezerRelatedArtists, searchDeezerArtists } from '../services/deezerService.js';
import { followTastes } from './listeningLibrary.js';
import { addPicked, bringSimilar, openingStage, pickedArtists, sendAway, showOthers, togglePicked } from './tasteBubbles.js';
import { artistQuery } from './useTopArtists.js';

const day = 24 * 3600_000;

/** @param {import('./tasteBubbles.js').Stage | null} state */
function stageAfter(state, action) {
  if (action.type === 'open') return state ?? openingStage(action.popular, action.follows);
  if (!state) return state;
  if (action.type === 'toggle') return togglePicked(state, action.id);
  if (action.type === 'similar') return bringSimilar(state, action.id, action.related);
  if (action.type === 'away') return sendAway(state, action.id);
  if (action.type === 'others') return showOthers(state);
  return action.type === 'add' ? addPicked(state, action.artist) : state;
}

/** @type {import('./tasteBubbles.js').Bubble[]} */
const none = [];

/** The artists of the bubbles, with what the listener does to them. Without a connection there are the classics, which need asking nobody. */
export function useTasteStage(followed = none) {
  const popular = useQuery({ queryKey: ['taste-popular'], staleTime: day, retry: 1, queryFn: ({ signal }) => getDeezerPopularArtists({ signal }) });
  const [state, dispatch] = useReducer(stageAfter, null);
  const { data, isError } = popular;
  useEffect(() => {
    if (data || isError) dispatch({ type: 'open', popular: data ?? [], follows: followed.map(artist => artist.name ?? '') });
  }, [data, followed, isError]);

  const bubbles = state?.stage ?? none;
  const similar = id => getDeezerRelatedArtists(id, { limit: 20 }).then(related => dispatch({ type: 'similar', id, related }), () => {});
  return {
    bubbles,
    picked: state ? pickedArtists(state) : [],
    toggle: id => {
      const adding = !bubbles.find(entry => entry.id === id)?.picked;
      dispatch({ type: 'toggle', id });
      if (adding) similar(id);
      return adding;
    },
    add: artist => {
      dispatch({ type: 'add', artist });
      similar(artist.id);
    },
    away: id => dispatch({ type: 'away', id }),
    others: () => dispatch({ type: 'others' }),
  };
}

/** The artists with a name like what is being written, once the writing stops for a moment. */
export function useArtistsNamed(words) {
  const [asked, setAsked] = useState('');
  const text = words.trim();
  useEffect(() => {
    const wait = setTimeout(() => setAsked(text), 300);
    return () => clearTimeout(wait);
  }, [text]);
  const found = useQuery({ queryKey: ['taste-search', asked], enabled: asked.length > 1, staleTime: day, retry: 1, queryFn: ({ signal }) => searchDeezerArtists(asked, { signal }) });
  return text.length > 1 && asked === text ? { artists: found.data ?? [], none: found.isSuccess && !found.data.length, failed: found.isError } : { artists: [], none: false, failed: false };
}

const again = 45_000;

/**
 * The artists picked in the welcome become artists the listener follows as soon as YouTube Music says which ones they are. They wait by their
 * names (`preferences.tastes`): without an answer they are asked for again, also the next time the app opens.
 */
export function useFollowTastes({ tastes, ready, setLibrary, onFollowed }) {
  const client = useQueryClient();
  const [round, setRound] = useState(0);
  const names = tastes.join('\n');
  const latest = useRef({ setLibrary, onFollowed });
  useEffect(() => { latest.current = { setLibrary, onFollowed }; });
  useEffect(() => {
    if (!ready || !names) return undefined;
    let wanted = true;
    let wait;
    Promise.all(names.split('\n').map(name => client.fetchQuery({ ...artistQuery({ name }), retry: 1 }).then(artist => ({ name, artist }), () => null))).then(answers => {
      if (!wanted) return;
      const known = answers.filter(Boolean);
      // All of them at once: each change of the followed artists would make Inicio ask again.
      if (known.length) {
        latest.current.setLibrary(library => followTastes(library, known));
        latest.current.onFollowed(known.filter(entry => entry.artist).length);
      }
      if (known.length < answers.length) wait = setTimeout(() => setRound(value => value + 1), again);
    });
    return () => { wanted = false; clearTimeout(wait); };
  }, [client, names, ready, round]);
}
