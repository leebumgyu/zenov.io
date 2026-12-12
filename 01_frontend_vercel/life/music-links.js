/* Public external listening links only. No remote content is fetched or embedded. */
function z72MusicLink(raw){
 if(typeof raw!=='string'||raw.length>500||/[\s\\]/.test(raw))throw Error('정확한 HTTPS 공식 콘텐츠 주소를 입력하세요.');
 const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)throw Error('HTTPS 공식 링크만 지원합니다.');
 const h=u.hostname,p=u.pathname;
 if(['www.youtube.com','youtube.com','music.youtube.com','m.youtube.com'].includes(h)){
  if(p==='/watch'&&/^[A-Za-z0-9_-]{11}$/.test(u.searchParams.get('v')||''))return 'https://'+h+'/watch?v='+u.searchParams.get('v');
  if(p==='/playlist'&&/^[A-Za-z0-9_-]{5,100}$/.test(u.searchParams.get('list')||''))return 'https://'+h+'/playlist?list='+u.searchParams.get('list');
 }
 if(h==='youtu.be'&&/^\/[A-Za-z0-9_-]{11}$/.test(p))return 'https://www.youtube.com/watch?v='+p.slice(1);
 if(h==='open.spotify.com'&&/^\/(track|playlist|album)\/[A-Za-z0-9]{22}$/.test(p))return 'https://open.spotify.com'+p;
 if(h==='music.apple.com'&&/^\/[a-z]{2}\/(album|song|playlist)\/[A-Za-z0-9._%~-]+\/[A-Za-z0-9.]+$/.test(p))return 'https://music.apple.com'+p+(/^\d+$/.test(u.searchParams.get('i')||'')?'?i='+u.searchParams.get('i'):'');
 throw Error('YouTube·YouTube Music·Spotify·Apple Music의 곡/앨범/재생목록 링크를 입력하세요.');
}
function z72ValidateMusic(rows,ids){
 if(!Array.isArray(rows)||rows.length>30)throw Error('음악 링크 최대 30개');
 const seen=new Set();return rows.map(r=>{if(!r||typeof r.title!=='string'||!r.title.trim()||r.title.length>100||!['healing','kpop','move','focus','sleep'].includes(r.category)||typeof r.chapter!=='string'||(r.chapter&&!ids.includes(r.chapter))||r.confirmed!==true)throw Error('음악 제목·분류·챕터·공식 콘텐츠 확인을 검토하세요.');let url=z72MusicLink(r.url);if(seen.has(url))throw Error('중복 음악 링크');seen.add(url);return {title:r.title.trim(),category:r.category,chapter:r.chapter,url,confirmed:true};});
}
const Z72_MUSIC_LABEL={healing:'힐링 음악',kpop:'K-POP',move:'운동 리듬',focus:'집중',sleep:'수면 준비'};
