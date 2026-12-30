import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {prepareShows,searchEpisodes,latestEpisodes} from '../app/catalogue.ts';
import {episodeLabel} from '../app/numbering.ts';

const readJson=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const shows=prepareShows(await readJson('../app/shows.json'),await readJson('../app/guest-overrides.json'));

// Expected results are derived from the catalogue, so these checks keep holding as the sync adds episodes.
const allEpisodes=shows.flatMap(show=>show.episodes.map(episode=>({show,episode})));
const creditedWith=name=>allEpisodes.filter(({episode})=>episode.guest.includes(name));
const ids=list=>list.map(({episode})=>episode.videoId).sort();

test('Bassi returns every episode crediting him, not every episode of those shows',()=>{
  const results=searchEpisodes(shows,'Bassi');
  const showsWithBassi=new Set(results.map(result=>result.show));
  assert.ok(results.length>0);
  assert.deepEqual(ids(results),ids(creditedWith('Bassi')));
  assert.ok(showsWithBassi.size>1);
  assert.ok(results.length<[...showsWithBassi].reduce((total,show)=>total+show.episodes.length,0));
  assert.deepEqual(searchEpisodes(shows,'  bAsSi  '),results);
});

test('panelist search tolerates extra spaces, handles and multi-word names',()=>{
  const spaced=searchEpisodes(shows,'madhur  virli');
  assert.ok(spaced.length>0);
  assert.deepEqual(spaced,searchEpisodes(shows,'Madhur Virli'));
  const handle=searchEpisodes(shows,'@madhurvirli');
  assert.ok(handle.length>0);
  assert.ok(handle.every(({episode})=>episode.guest.toLowerCase().includes('madhur virli')));
  assert.ok(searchEpisodes(shows,'bassi roast').some(({show})=>show.name==='Pretty Good Roast Show'));
});

test('category filters apply to home episode results',()=>{
  for(const category of new Set(shows.map(show=>show.category)))
    assert.deepEqual(ids(searchEpisodes(shows,'Bassi',category)),ids(creditedWith('Bassi').filter(({show})=>show.category===category)));
  assert.ok(searchEpisodes(shows,'Bassi','Roasts').length>0);
  assert.deepEqual(searchEpisodes(shows,'Bassi','No such category'),[]);
});

test('show and host searches still find episodes; empty and unknown queries have no results',()=>{
  const show=shows[0];
  assert.equal(searchEpisodes(shows,show.name).length,show.episodes.length);
  assert.ok(searchEpisodes(shows,show.host).some(result=>result.show===show));
  assert.deepEqual(searchEpisodes(shows,'   '),[]);
  assert.deepEqual(searchEpisodes(shows,'no-such-panelist-123'),[]);
});

test('search respects curated credits and returns the original episode index',()=>{
  const show={...shows[0],host:'Host',episodes:[{title:'First',guest:'Old guest',videoId:'first'},{title:'Second',guest:'Old guest',videoId:'second'}]};
  const prepared=prepareShows([show],{second:'Bassi, Host'});
  const results=searchEpisodes(prepared,'Bassi');
  assert.equal(results.length,1);
  assert.equal(results[0].index,1);
  assert.equal(results[0].episode.guest,'Host, Bassi');
  assert.equal(searchEpisodes(prepared,'Old guest').length,1);
});

test('carousel contains the latest listed public episode from every show, excluding later member extras',()=>{
  const featured=latestEpisodes(shows);
  assert.equal(featured.length,shows.length);
  for(const {show,episode,index} of featured){
    assert.equal(episode,show.episodes.filter(item=>!item.membersOnly).at(-1));
    assert.equal(show.episodes[index],episode);
    assert.ok(!episode.membersOnly);
  }
  // The lead slide is the most recently published selection, whatever the weekly sync has added.
  const dates=featured.map(({episode})=>Date.parse(episode.publishedAt)).filter(Number.isFinite);
  assert.ok(dates.length>0);
  assert.equal(Date.parse(featured[0].episode.publishedAt),Math.max(...dates));
});

test('dated selections appear newest first, with deterministic legacy fallback and no members-only shows',()=>{
  const show=shows[0];
  const episode={title:'Episode',videoId:'public',guest:'Guest'};
  const input=[
    {...show,name:'Legacy',episodes:[episode]},
    {...show,name:'Older',episodes:[{...episode,publishedAt:'2026-11-20T12:00:00Z'}]},
    {...show,name:'Newer',episodes:[{...episode,publishedAt:'2026-11-28T12:00:00Z'}]},
    {...show,name:'Members',episodes:[{...episode,membersOnly:true}]},
    {...show,name:'Empty',episodes:[]},
  ];
  assert.deepEqual(latestEpisodes(input).map(result=>result.show.name),['Newer','Older','Legacy']);
  assert.deepEqual(latestEpisodes([]),[]);
});

const labels=(numbering,episodes)=>{
  const show={...shows[0],name:'Any show',numbering,episodes:episodes.map((episode,index)=>({guest:'Guest',videoId:String(index),...(typeof episode==='string'?{title:episode}:episode)}))};
  return show.episodes.map((_,index)=>episodeLabel(show,index));
};

test('episode labels follow titles, then the numbering mode, with per-episode corrections',()=>{
  assert.deepEqual(labels(undefined,['Show S1 EP 1','Show S1 Finale','Show S2E1','Untagged']),['S1 · EP 01','S1 · FINALE','S2 · EP 01','EP 04']);
  assert.deepEqual(labels('continue',['S1 PREMIER','Untitled','S2 Ep 1','Untitled']),['S1 · EP 01','S1 · EP 02','S2 · EP 01','S2 · EP 02']);
  assert.deepEqual(labels('sequential',['Ep 9','Any',{title:'Live',special:true},{title:'Any',live:true}]),['EP 01','EP 02','LIVE SPECIAL','EP 03 · LIVE']);
  assert.deepEqual(labels('sequential',['Any','Any',{title:'New format',season:2},'Any']),['S1 · EP 01','S1 · EP 02','S2 · EP 01','S2 · EP 02']);
  assert.deepEqual(labels('continue',[{title:'Wrong Ep2',number:6},'Next']),['EP 06','EP 07']);
});
