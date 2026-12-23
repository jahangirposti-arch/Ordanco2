const weekdays = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** The key of a day in listeningDays: its local date. @param {Date} date */
export function dayKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

/** Whole days between two dates, counted on the calendar. @param {Date} from @param {Date} to */
function daysBetween(from, to) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/** "Hoy", "Ayer", the weekday in the last week, then "15 de diciembre" (and its year when it is not this one). */
export function dayTitle(date, now = new Date()) {
  const ago = daysBetween(date, now);
  if (ago === 0) return 'Hoy';
  if (ago === 1) return 'Ayer';
  if (ago > 1 && ago < 7) return weekdays[date.getDay()];
  const day = `${date.getDate()} de ${months[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? day : `${day} de ${date.getFullYear()}`;
}

/** "1 h 12 min", "35 min", "Menos de 1 min". @param {number} seconds */
export function listeningTime(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return 'Menos de 1 min';
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
}

/**
 * The history in days, the newest first: each song under the day it was last heard, with what that day added up to in
 * listening time. The history keeps one entry per song, so a song heard on two days appears on the later one.
 * @template {{ lastPlayedAt: number }} T
 * @param {T[]} entries
 * @param {Record<string, { seconds: number, plays: number }>} listeningDays
 * @param {Date} [now]
 * @returns {{ key: string, title: string, seconds: number, plays: number, entries: T[] }[]}
 */
export function historyByDay(entries, listeningDays = {}, now = new Date()) {
  /** @type {Map<string, { key: string, title: string, seconds: number, plays: number, entries: T[] }>} */
  const days = new Map();
  for (const entry of [...entries].filter(item => item.lastPlayedAt > 0).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)) {
    const date = new Date(entry.lastPlayedAt);
    const key = dayKey(date);
    let day = days.get(key);
    if (!day) {
      day = { key, title: dayTitle(date, now), seconds: listeningDays[key]?.seconds ?? 0, plays: listeningDays[key]?.plays ?? 0, entries: [] };
      days.set(key, day);
    }
    day.entries.push(entry);
  }
  return [...days.values()];
}
