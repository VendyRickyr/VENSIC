// Verify the Internet Archive source returns real, playable tracks.
const SEARCH='https://archive.org/advancedsearch.php';
const META='https://archive.org/metadata';
const build=(q,rows)=>{const u=new URL(SEARCH);
 for(const[p,v]of[['q',q],['fl[]','identifier'],['fl[]','title'],['fl[]','creator'],['fl[]','downloads'],['rows',String(rows)],['output','json'],['sort[]','downloads desc']])u.searchParams.append(p,v);
 return u.toString();};

const r=await fetch(build('collection:(audio_music OR etree) AND mediatype:audio',10));
const j=await r.json();
const docs=(j.response?.docs||[]).filter(d=>d.identifier);
console.log('items found:', docs.length);

let ok=0, noMp3=0;
for(const d of docs){
  const m=await (await fetch(`${META}/${encodeURIComponent(d.identifier)}`)).json();
  const mp3=(m.files||[]).filter(f=>/\.mp3$/i.test(f.name));
  if(!mp3.length){noMp3++; continue;}
  ok++;
  if(ok<=3){
    const f=mp3[0];
    const url=`https://archive.org/download/${encodeURIComponent(d.identifier)}/${encodeURIComponent(f.name)}`;
    const head=await fetch(url,{headers:{Range:'bytes=0-2000'}});
    console.log(`  OK ${d.identifier}`);
    console.log(`     "${(d.title||'').slice(0,42)}" | len=${f.length||'?'}s | http=${head.status} ${head.headers.get('content-type')}`);
  }
}
console.log(`\nwith mp3: ${ok}/${docs.length} (tanpa mp3: ${noMp3})`);
