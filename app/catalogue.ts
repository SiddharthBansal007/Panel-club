export type Episode = {
  title: string;
  videoId: string;
  guest: string;
  duration?: number;
  membersOnly?: boolean;
  live?: boolean;
  special?: boolean;
  season?: number;
  number?: number;
  publishedAt?: string;
};

export type Show = {
  name: string;
  host: string;
  category: string;
  description: string;
  episodes: Episode[];
  numbering?: 'continue' | 'sequential';
  sourceUrl?: string;
  checkedAt?: string;
  coverVideoId: string;
  availabilityNote?: string;
};

export type EpisodeResult = { show: Show; episode: Episode; index: number };

const personKey = (name: string) => name.normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '')
  .toLowerCase().replace(/^ashishsolanki$/, 'aashishsolanki');

export function prepareShows(data: Show[], overrides: Record<string, string>): Show[] {
  return data.map(show => ({
    ...show,
    episodes: show.episodes.map(episode => {
      const names = [
        ...show.host.split(/\s*(?:&|\band\b)\s*/i),
        ...(overrides[episode.videoId] ?? episode.guest).split(/\s*(?:,|&)\s*/),
      ];
      const seen = new Set<string>();
      const guest = names.filter(name => {
        const key = personKey(name);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).join(', ');
      return { ...episode, guest };
    }),
  }));
}

export function searchEpisodes(shows: Show[], query: string, category = 'All shows'): EpisodeResult[] {
  const terms = query.toLowerCase().split(/[^a-z0-9]+/).map(personKey).filter(Boolean);
  if (!terms.length) return [];
  return shows.filter(show => category === 'All shows' || show.category === category)
    .flatMap(show => show.episodes.map((episode, index) => ({ show, episode, index })))
    .filter(({ show, episode }) => {
      const text = personKey(`${show.name} ${show.host} ${episode.title} ${episode.guest}`);
      return terms.every(term => text.includes(term));
    });
}

export function latestEpisodes(shows: Show[]): EpisodeResult[] {
  // The catalogue is appended oldest to newest. Legacy entries have no upload
  // dates, so use the last public entry per show rather than inventing a date.
  return shows.flatMap(show => {
    const publicEpisodes = show.episodes.map((episode, index) => ({ show, episode, index }))
      .filter(({ episode }) => !episode.membersOnly);
    return publicEpisodes.slice(-1);
  }).sort((a, b) => {
    const time = (episode: Episode) => Date.parse(episode.publishedAt ?? '') || 0;
    return time(b.episode) - time(a.episode);
  });
}
