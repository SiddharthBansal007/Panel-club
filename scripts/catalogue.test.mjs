import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {prepareShows,searchEpisodes,latestEpisodes} from '../app/catalogue.ts';

const readJson=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const shows=prepareShows(await readJson('../app/shows.json'),await readJson('../app/guest-overrides.json'));

test('Bassi returns the nine credited episodes across seven shows, not every episode of those shows',()=>{
  const results=searchEpisodes(shows,'Bassi');
  assert.equal(results.length,9);
  assert.equal(new Set(results.map(result=>result.show.name)).size,7);
  assert.ok(results.every(({episode})=>episode.guest.includes('Bassi')));
  assert.equal(new Set(results.map(({episode})=>episode.videoId)).size,results.length);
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
  const results=searchEpisodes(shows,'Bassi','Roasts');
  assert.equal(results.length,1);
  assert.equal(results[0].show.name,'Pretty Good Roast Show');
  assert.equal(searchEpisodes(shows,'Bassi','Advice & banter').length,0);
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
