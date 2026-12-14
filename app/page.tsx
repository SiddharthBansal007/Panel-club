'use client';
import {useState,useRef} from 'react';
import {ArrowUpRight, ArrowRight, Search, Play, X, Mic2, Tv, SlidersHorizontal, ChevronLeft, ChevronRight,Lock} from 'lucide-react';
import showsData from './shows.json';
import guestOverridesData from './guest-overrides.json';
import VideoThumbnail from './video-thumbnail';
import {prepareShows,searchEpisodes,latestEpisodes,type Show,type EpisodeResult} from './catalogue';

const shows=prepareShows(showsData as Show[],guestOverridesData);
const spotlightEpisodes=latestEpisodes(shows);
const categories=['All shows','Panel shows','Game shows','Roasts','Advice & banter'];
const episodeWords:Record<string,number>={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const padEpisode=(value:number)=>String(value).padStart(2,'0');
function episodeInfo(show:string,title:string,index:number){
 const seasonMatch=title.match(/S(?:EASON)?\s*0?(\d+)(?=\s|[.\-|]|EP)/i);
 const episodeMatch=title.match(/EP(?:ISODE)?\.?\s*0?(\d+)/i);
 const wordMatch=title.match(/episode\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
 const partMatch=title.match(/\bP(?:ART|T)?\s*[-.]?\s*\(?(\d+)/i);
 const sxeMatch=title.match(/\bS(\d+)\s*-?\s*E(\d+)\b/i);
 let season=sxeMatch?Number(sxeMatch[1]):seasonMatch?Number(seasonMatch[1]):undefined;
 let episode=sxeMatch?Number(sxeMatch[2]):episodeMatch?Number(episodeMatch[1]):wordMatch?episodeWords[wordMatch[1].toLowerCase()]:undefined;
 if(show==='Relationshit Advice'&&index<28){if(index<6){season=1;episode=index+1}else if(index<16){season=2;episode=index-5}else if(index<21){season=3;episode=index-15}else{season=4;episode=index-20}}
 if(show==='The General Fun Game Show'){if(index<9){season=1}else if(index<17){season=2}else{season=3}if(!episode&&!/finale/i.test(title))episode=index<9?index+1:index<17?index-8:index-16}
 if(show==='Lie Hard'){season=index<10?1:index<16?2:3;if(!episode)episode=index<10?index+1:index<16?index-9:index-15}
 if(show==='Akal ke Ghode'){season=index<14?1:2;episode=index<14?episode??index+1:index-13}
 if(show==='Unpopular Opinions'){if(index<17){season=1;episode=index+1}else if(!season){season=2;episode=1}}
 // Spender Bender's own numbering (shown on its thumbnails) counts most live shows but skips three early live specials.
 let special=false;
 if(show==='Spender Bender'){const specials=[24,25,47];season=undefined;special=specials.includes(index);episode=special?undefined:index+1-specials.filter(i=>i<index).length}
 if(/premier/i.test(title)&&!episode)episode=1;
 return {season,episode,special,part:partMatch?Number(partMatch[1]):undefined,finale:/finale/i.test(title)};
}
// One season per episode. An untagged episode before a show's last tagged one belongs to the season before it (Season 1 at
// the start); untagged episodes after it (e.g. Relationshit Advice's weekly uploads after S4) stay seasonless.
function showSeasons(show:Show){
 const raw=show.episodes.map((episode,index)=>episode.membersOnly?undefined:episodeInfo(show.name,episode.title,index).season);
 let last=-1;
 raw.forEach((season,index)=>{if(season)last=index});
 let current=1;
 return raw.map((season,index)=>show.episodes[index].membersOnly||index>last?undefined:current=season??current);
}
const bonusEpisode=(title:string)=>title.match(/bonus\s*ep(?:isode)?\.?\s*0?(\d+)/i);
// Public bonus episodes get their own "Season N Bonus" tab; this offset keeps their group ids apart from plain season numbers.
const BONUS_GROUP=1000;
function episodeLabel(show:Show,index:number){
 const {title,membersOnly}=show.episodes[index];
 const bonus=bonusEpisode(title);
 if(membersOnly){
  const kind=bonus?`BONUS EP ${padEpisode(Number(bonus[1]))}`:/\bbts\b|behind the scenes/i.test(title)?'BTS':/bonus clip/i.test(title)?'BONUS CLIP':'';
  return kind?`MEMBERS ONLY · ${kind}`:'MEMBERS ONLY';
 }
 const {episode,special,part,finale}=episodeInfo(show.name,show.episodes[index].title,index);
 const season=showSeasons(show)[index];
 const prefix=season?`S${season} · `:'';
 // Bonus episodes that went public (e.g. Latent S2 Bonus EPs) keep their own numbering instead of clashing with EP 01.
 if(bonus)return `${prefix}BONUS EP ${padEpisode(Number(bonus[1]))}`;
 const partText=part?` · PT ${padEpisode(part)}`:'';
 if(special)return `${prefix}LIVE SPECIAL${partText}`;
 const liveText=show.episodes[index].live?' · LIVE':'';
 if(finale&&!episode)return `${prefix}FINALE${partText}${liveText}`;
 return `${prefix}EP ${padEpisode(episode??index+1)}${partText}${liveText}`;
}
export default function Home(){
 const [query,setQuery]=useState('');const [episodeQuery,setEpisodeQuery]=useState('');const [season,setSeason]=useState<number|null>(null);const [category,setCategory]=useState('All shows');const [selected,setSelected]=useState<Show|null>(null);const [spotlightIndex,setSpotlightIndex]=useState(0);const dialog=useRef<HTMLDialogElement>(null);
 const normalizedQuery=query.trim().toLowerCase();
 const visible=shows.filter(show=>category==='All shows'||show.category===category);
 const results=searchEpisodes(shows,query,category);
 const resultCount=normalizedQuery?results.length:visible.length;
 const normalizedEpisodeQuery=episodeQuery.trim().toLowerCase();
 const episodeSeasons=selected?showSeasons(selected):[];
 const seasons=[...new Set(episodeSeasons.filter((value):value is number=>!!value))];
 const episodeGroups=selected?selected.episodes.map((episode,index)=>episode.membersOnly?-1:episodeSeasons[index]&&bonusEpisode(episode.title)?BONUS_GROUP+episodeSeasons[index]!:episodeSeasons[index]??0):[];
 const bonusSeasons=[...new Set(episodeGroups.filter(value=>value>BONUS_GROUP))];
 const otherCount=episodeGroups.filter(value=>value===0).length;
 const membersCount=episodeGroups.filter(value=>value===-1).length;
 const filteredEpisodes=selected?selected.episodes.filter((episode,index)=>(season===null||episodeGroups[index]===season)&&(!normalizedEpisodeQuery||`${episode.title} ${episode.guest}`.toLowerCase().includes(normalizedEpisodeQuery))):[];
 function openShow(s:Show){setEpisodeQuery('');setSeason(null);setSelected(s);dialog.current?.showModal()}
 const featured=spotlightEpisodes[spotlightIndex];
 function moveSpotlight(step:number){setSpotlightIndex(index=>(index+step+spotlightEpisodes.length)%spotlightEpisodes.length)}
 return <><header><a className="brand" href="#"><span className="brand-icon"><Mic2 size={21}/></span>PANEL<span className="brand-light">CLUB</span><span className="brand-dot">*</span></a><nav><a href="#shows" className="nav-active">Discover shows</a><span className="nav-note">THE INDIAN COMEDY DIRECTORY</span></nav><span className="edition">VOL. 01 <span> / </span> INDIA</span></header>
 <main><section className="intro"><div><div className="eyebrow"><span/> GOOD COMPANY. QUESTIONABLE ADVICE.</div><h1>Your next laugh.<br/><span>All in one place.</span></h1><p>India’s comedy panels, chaotic games and unapologetic roasts.</p></div><div className="intro-note"><span className="asterisk">✳</span><p>{shows.length} shows.<br/>Zero serious conversations.</p></div></section>
 {featured&&<section className="spotlight" aria-label="Latest episodes" aria-roledescription="carousel">
  <div className="spotlight-copy">
   <div className="spotlight-meta"><span className="pill">LATEST EPISODES</span><span className="feature-category">{featured.show.category.toUpperCase()}</span><span className="spotlight-counter">{String(spotlightIndex+1).padStart(2,'0')} / {String(spotlightEpisodes.length).padStart(2,'0')}</span></div>
   <div className="spotlight-details" aria-live="polite" aria-atomic="true"><button className="spotlight-show" data-umami-event="View show" data-umami-event-show={featured.show.name} onClick={()=>openShow(featured.show)} aria-label={`Browse episodes of ${featured.show.name}`}>{featured.show.name} · {episodeLabel(featured.show,featured.index)}</button><h2 title={featured.episode.title}>{featured.episode.title}</h2><p className="spotlight-guests" title={featured.episode.guest}>{featured.episode.guest}</p></div>
   <a className="primary" data-umami-event="Watch episode" data-umami-event-show={featured.show.name} data-umami-event-episode={featured.episode.title} href={`https://www.youtube.com/watch?v=${featured.episode.videoId}`} target="_blank" rel="noreferrer"><Play size={17} fill="currentColor"/> Watch episode</a>
   <div className="spotlight-controls"><button onClick={()=>moveSpotlight(-1)} aria-label="Previous episode"><ChevronLeft size={18}/></button><div className="spotlight-dots" aria-label={`Slide ${spotlightIndex+1} of ${spotlightEpisodes.length}`}>{spotlightEpisodes.map(({show,episode},index)=><button key={episode.videoId} className={index===spotlightIndex?'active':''} onClick={()=>setSpotlightIndex(index)} aria-label={`Latest episode of ${show.name}`} aria-current={index===spotlightIndex?'true':undefined}/>)}</div><button onClick={()=>moveSpotlight(1)} aria-label="Next episode"><ChevronRight size={18}/></button></div>
  </div>
  <a className="spotlight-image" data-umami-event="Watch episode" data-umami-event-show={featured.show.name} data-umami-event-episode={featured.episode.title} key={`image-${featured.episode.videoId}`} href={`https://www.youtube.com/watch?v=${featured.episode.videoId}`} target="_blank" rel="noreferrer" aria-label={`Watch ${featured.episode.title}`}><VideoThumbnail key={featured.episode.videoId} videoId={featured.episode.videoId} alt={`${featured.episode.title} thumbnail from YouTube`}/><span className="big-play"><Play size={28} fill="currentColor"/></span><span className="image-caption">{featured.show.name.toUpperCase()} <ArrowUpRight size={18}/></span></a>
 </section>}
 <section id="shows" className="catalogue"><div className="section-head"><div className="section-title"><h2>Find your kind of funny</h2><span>{shows.length.toString().padStart(2,'0')} SHOWS</span></div><label className="search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search shows, hosts, panelists or episodes" aria-label="Search shows, hosts, panelists or episodes"/>{query&&<button onClick={()=>setQuery('')} aria-label="Clear search"><X size={16}/></button>}</label></div><div className="filter-row"><div className="filters" aria-label="Show categories">{categories.map(c=><button key={c} aria-pressed={category===c} className={category===c?'active':''} onClick={()=>setCategory(c)}>{c}</button>)}</div><span className="filter-count" role="status"><SlidersHorizontal size={15}/> {resultCount} {normalizedQuery?(resultCount===1?'episode':'episodes'):'shows'}</span></div>
 {normalizedQuery?<div className="home-search-results"><p className="search-summary" role="status">{results.length} {results.length===1?'episode':'episodes'} matching “{query.trim()}”</p><div className="episodes home-episodes">{results.map(result=><HomeEpisode key={result.episode.videoId} result={result} onOpenShow={openShow}/>)}</div></div>:<div className="grid">{visible.map(s=><article className="show-card" key={s.name}><button className="card-action" data-umami-event="View show" data-umami-event-show={s.name} onClick={()=>openShow(s)} aria-label={`View episodes of ${s.name}`}><span className="card-image"><img src={`https://i.ytimg.com/vi/${s.coverVideoId}/hqdefault.jpg`} alt={`${s.name} episode 1 thumbnail from YouTube`} loading="lazy"/><span className="card-category">{s.category}</span><span className="card-play"><Play size={18} fill="currentColor"/></span></span><span className="card-heading"><span className="card-title" role="heading" aria-level={3}>{s.name}</span><ArrowUpRight size={18}/></span><span className="host">Hosted by <span>{s.host}</span></span><span className="card-bottom"><span className="card-bottom-action"><Tv size={15}/> {s.episodes.filter(episode=>!episode.membersOnly).length} episodes <ArrowRight size={14}/></span></span></button></article>)}</div>}{!resultCount&&<div className="empty"><Search size={30}/><h3>{normalizedQuery?'No episodes found':'No shows found'}</h3><p>Try another title, host, guest, panelist, or category.</p><button className="primary" onClick={()=>{setQuery('');setCategory('All shows')}}>View all shows</button></div>}
 </section><footer><a href="#" className="brand">PANEL<span className="brand-light">CLUB</span><span className="brand-dot">*</span></a><p>Made for the love of Indian comedy.</p><span>Thumbnails & episodes via YouTube.</span></footer></main>
 <dialog aria-labelledby="episode-dialog-title" ref={dialog} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}} onClose={()=>setSelected(null)}><div className="dialog-inner">{selected&&<><button className="close" aria-label="Close episodes" onClick={()=>dialog.current?.close()}><X size={22}/></button><span className="eyebrow">{selected.category}</span><h2 id="episode-dialog-title">{selected.name}</h2><p className="dialog-host">Hosted by <strong>{selected.host}</strong></p>{selected.availabilityNote&&<p className="availability-note">{selected.availabilityNote}</p>}<div className="episode-header"><h3>Episodes & parts <span className="episode-total">{selected.episodes.length}</span></h3><span>Public uploads · Watch on YouTube</span></div><label className="search episode-search"><Search size={18}/><input value={episodeQuery} onChange={e=>setEpisodeQuery(e.target.value)} placeholder="Search titles, guests or panelists" aria-label="Search episode titles, guests or panelists"/>{episodeQuery&&<button onClick={()=>setEpisodeQuery('')} aria-label="Clear episode search"><X size={16}/></button>}</label>{(seasons.length>1||membersCount>0||bonusSeasons.length>0)&&<div className="filters season-filters" aria-label="Seasons"><button aria-pressed={season===null} className={season===null?'active':''} onClick={()=>setSeason(null)}>All seasons <span className="season-count">{selected.episodes.length}</span></button>{seasons.map(value=><button key={value} aria-pressed={season===value} className={season===value?'active':''} onClick={()=>setSeason(value)}>Season {value} <span className="season-count">{episodeGroups.filter(item=>item===value).length}</span></button>)}{bonusSeasons.map(value=><button key={value} aria-pressed={season===value} className={season===value?'active':''} onClick={()=>setSeason(value)}>Season {value-BONUS_GROUP} Bonus <span className="season-count">{episodeGroups.filter(item=>item===value).length}</span></button>)}{otherCount>0&&<button aria-pressed={season===0} className={season===0?'active':''} onClick={()=>setSeason(0)}>Other episodes <span className="season-count">{otherCount}</span></button>}{membersCount>0&&<button aria-pressed={season===-1} className={season===-1?'active members':'members'} onClick={()=>setSeason(-1)}><Lock size={13}/> Members only <span className="season-count">{membersCount}</span></button>}</div>}<div className="episodes">{filteredEpisodes.map(ep=><a key={ep.videoId} className="episode" data-umami-event="Watch episode" data-umami-event-show={selected.name} data-umami-event-episode={ep.title} href={`https://www.youtube.com/watch?v=${ep.videoId}`} target="_blank" rel="noreferrer"><div><img src={`https://i.ytimg.com/vi/${ep.videoId}/hqdefault.jpg`} alt={`${ep.title} thumbnail`} loading="lazy"/><span className="episode-play"><Play size={19} fill="currentColor"/></span></div><section><span className={ep.membersOnly?'episode-label members-label':'episode-label'}>{ep.membersOnly&&<Lock size={11}/>}{episodeLabel(selected,selected.episodes.indexOf(ep))} · YOUTUBE</span><h4>{ep.title}</h4><span className="episode-guest"><span className="guest-label">Guest/Panelist</span><span className="guest-value">{ep.guest}</span></span></section></a>)}</div>{episodeQuery&&!filteredEpisodes.length&&<p className="episode-empty">No episodes match “{episodeQuery}”.</p>}<p className="catalogue-note">Public episodes and episode parts checked {selected.checkedAt}. Private, deleted, and members-only videos may be unavailable.</p><a className="more-link" href={selected.sourceUrl||`https://www.youtube.com/results?search_query=${encodeURIComponent(selected.name+' '+selected.host+' full episodes')}`} target="_blank" rel="noreferrer">Open official YouTube catalogue <ArrowUpRight size={17}/></a></>}</div></dialog></>;
}

function HomeEpisode({result:{show,episode,index},onOpenShow}:{result:EpisodeResult;onOpenShow:(show:Show)=>void}){
 return <div className="home-episode-wrap"><a className="episode home-episode" data-umami-event="Watch episode" data-umami-event-show={show.name} data-umami-event-episode={episode.title} href={`https://www.youtube.com/watch?v=${episode.videoId}`} target="_blank" rel="noreferrer" aria-label={`Watch ${episode.title} on YouTube`}>
  <div><img src={`https://i.ytimg.com/vi/${episode.videoId}/hqdefault.jpg`} alt={`${episode.title} thumbnail`} loading="lazy"/><span className="episode-play"><Play size={19} fill="currentColor"/></span></div>
  <section><span className="result-show">{show.name}</span><span className={episode.membersOnly?'episode-label members-label':'episode-label'}>{episode.membersOnly&&<Lock size={11}/>}{episodeLabel(show,index)}</span><h4>{episode.title}</h4><span className="episode-guest"><span className="guest-label">Guest/Panelist</span><span className="guest-value">{episode.guest}</span></span><span className="watch"><Play size={13}/> Watch on YouTube</span></section>
 </a><button className="result-show-action" data-umami-event="View show" data-umami-event-show={show.name} onClick={()=>onOpenShow(show)} aria-label={`View all episodes of ${show.name}`}>View show <ArrowUpRight size={14}/></button></div>;
}
