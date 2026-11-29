'use client';

import {useState} from 'react';

export default function VideoThumbnail({videoId,alt}:{videoId:string;alt:string}) {
 const [fallback,setFallback]=useState(false);
 // hqdefault is a 4:3 image with baked-in letterboxing. Both of these
 // variants provide widescreen artwork; older uploads may lack maxres.
 return <img
  src={`https://i.ytimg.com/vi/${videoId}/${fallback?'mqdefault':'maxresdefault'}.jpg`}
  alt={alt}
  onError={()=>{if(!fallback)setFallback(true)}}
  onLoad={event=>{
   const image=event.currentTarget;
   if(!fallback&&(image.naturalWidth<640||Math.abs(image.naturalWidth/image.naturalHeight-16/9)>.05))setFallback(true);
  }}
 />;
}
