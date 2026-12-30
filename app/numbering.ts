import type { Episode, Show } from './catalogue';

export type EpisodeNumber = { season?: number; episode?: number; part?: number; finale: boolean };

const episodeWords = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const numberFrom = (match: RegExpMatchArray | null) => match ? Number(match[1]) : undefined;
const padEpisode = (value: number) => String(value).padStart(2, '0');

export const bonusEpisode = (title: string) => numberFrom(title.match(/bonus\s*ep(?:isode)?\.?\s*0?(\d+)/i));

function numbersInTitle(title: string): { season?: number; episode?: number } {
  const sxe = title.match(/\bS(\d+)\s*-?\s*E(\d+)\b/i);
  if (sxe) return { season: Number(sxe[1]), episode: Number(sxe[2]) };
  const word = title.match(new RegExp(`episode\\s+(${episodeWords.join('|')})\\b`, 'i'));
  return {
    season: numberFrom(title.match(/\bS(?:EASON)?\s*0?(\d+)(?=\s|[.\-|]|EP)/i)),
    episode: numberFrom(title.match(/EP(?:ISODE)?\.?\s*0?(\d+)/i))
      ?? (word ? episodeWords.indexOf(word[1].toLowerCase()) + 1 : undefined)
      ?? (/premier/i.test(title) ? 1 : undefined),
  };
}

// Numbers come from, in order: the episode's own `season`/`number` in shows.json, its title, then the show's `numbering`:
//   (none)       leave it out; the label falls back to the position in the catalogue
//   "continue"   carry on from the previous episode when the title has no number
//   "sequential" always carry on from the previous episode; numbers in titles are ignored
// Counting restarts at 1 when the season changes, and skips `special` episodes and finales.
export function numberEpisodes(show: Pick<Show, 'numbering' | 'episodes'>): EpisodeNumber[] {
  let lastSeason: number | undefined;
  let lastEpisode = 0;
  const numbers = show.episodes.map((item: Episode): EpisodeNumber => {
    const part = numberFrom(item.title.match(/\bP(?:ART|T)?\s*[-.]?\s*\(?(\d+)/i));
    const finale = /finale/i.test(item.title);
    if (item.membersOnly) return { part, finale };
    const titled = show.numbering === 'sequential' ? {} : numbersInTitle(item.title);
    const season = item.season ?? titled.season ?? (show.numbering ? lastSeason : undefined);
    if (season !== lastSeason) lastEpisode = 0;
    lastSeason = season;
    if (item.special) return { season, part, finale };
    let episode = item.number ?? titled.episode;
    if (episode === undefined && show.numbering && !finale) episode = lastEpisode + 1;
    if (episode !== undefined) lastEpisode = episode;
    return { season, episode, part, finale };
  });
  // An untagged episode before a show's last tagged one belongs to the season before it (Season 1 at the start);
  // untagged episodes after it (e.g. Relationshit Advice's weekly uploads after S4) stay seasonless.
  const lastTagged = numbers.reduce((last, { season }, index) => season ? index : last, -1);
  let current = 1;
  return numbers.map((item, index) => show.episodes[index].membersOnly || index > lastTagged
    ? { ...item, season: undefined }
    : { ...item, season: current = item.season ?? current });
}

const cache = new WeakMap<Show, EpisodeNumber[]>();
function numbersFor(show: Show) {
  let numbers = cache.get(show);
  if (!numbers) cache.set(show, numbers = numberEpisodes(show));
  return numbers;
}

export const showSeasons = (show: Show) => numbersFor(show).map(({ season }) => season);

export function episodeLabel(show: Show, index: number) {
  const { title, membersOnly, special, live } = show.episodes[index];
  const bonus = bonusEpisode(title);
  if (membersOnly) {
    const kind = bonus !== undefined ? `BONUS EP ${padEpisode(bonus)}` : /\bbts\b|behind the scenes/i.test(title) ? 'BTS' : /bonus clip/i.test(title) ? 'BONUS CLIP' : '';
    return kind ? `MEMBERS ONLY · ${kind}` : 'MEMBERS ONLY';
  }
  const { season, episode, part, finale } = numbersFor(show)[index];
  const prefix = season ? `S${season} · ` : '';
  // Bonus episodes that went public (e.g. Latent S2 Bonus EPs) keep their own numbering instead of clashing with EP 01.
  if (bonus !== undefined) return `${prefix}BONUS EP ${padEpisode(bonus)}`;
  const partText = part ? ` · PT ${padEpisode(part)}` : '';
  if (special) return `${prefix}LIVE SPECIAL${partText}`;
  const liveText = live ? ' · LIVE' : '';
  if (finale && !episode) return `${prefix}FINALE${partText}${liveText}`;
  return `${prefix}EP ${padEpisode(episode ?? index + 1)}${partText}${liveText}`;
}
