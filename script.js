// QUICK · NO TYPING: tap-only scheduling; single rAF loop; proxy optional for server KST
const $ = (q)=>document.querySelector(q);
let dUTC=0, dSRV=null, srvTimer=null, cdTimer=null, timers=[];

function kst(ts){ return new Date(ts).toLocaleString('ko-KR',{hour12:false,timeZone:'Asia/Seoul'}) + ' (KST)'; }

function tick(){
  const now = Date.now();
  const base = now + dUTC;
  $('#kst').textContent = kst(base);
  if (dSRV!==null){
    const srv = now + dSRV + 9*3600*1000;
    const d = new Date(srv).toISOString().replace('T',' ').replace('Z','') + ' (KST)';
    $('#srv-kst').textContent = d;
    $('#srv-kst').classList.remove('dim');
  }
  requestAnimationFrame(tick);
}

async function syncUTC(){
  try{
    const ctrl = new AbortController();
    const id = setTimeout(()=>ctrl.abort(), 2000);
    const r = await fetch('https://worldtimeapi.org/api/timezone/Etc/UTC',{signal:ctrl.signal, cache:'no-store'});
    clearTimeout(id);
    const js = await r.json();
    dUTC = Date.parse(js.utc_datetime) - Date.now();
    $('#status').textContent = '표준시 동기화됨';
  }catch(e){
    dUTC = 0;
    $('#status').textContent = '표준시 서버 실패 — 로컬로 표시';
  }
}

async function startServer(host){
  if (srvTimer){ clearInterval(srvTimer); srvTimer=null; }
  const fetchOnce = async ()=>{
    try{
      const ctrl = new AbortController();
      const id = setTimeout(()=>ctrl.abort(), 2000);
      const r = await fetch(`http://localhost:8787/api/servertime?host=${encodeURIComponent(host)}`, {signal:ctrl.signal, cache:'no-store'});
      clearTimeout(id);
      if (!r.ok) throw new Error('proxy fail');
      const js = await r.json();
      const serverNow = Date.parse(js.nowUTC || js.serverDateUTC);
      dSRV = serverNow - Date.now();
      $('#host-status').textContent = `서버시각 동작 중 · ${host}`;
      $('#srv-note').textContent = '프록시 OK';
    }catch(e){
      dSRV = null;
      $('#host-status').textContent = '서버시각 비활성 — 프록시 필요';
      $('#srv-note').textContent = '프록시 없음';
      $('#srv-kst').classList.add('dim');
    }
  };
  await fetchOnce();
  srvTimer = setInterval(fetchOnce, 2000);
}

function beep(){
  try{
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 900; g.gain.value = 0.05; o.start();
    setTimeout(()=>{o.stop(); ctx.close();}, 160);
  }catch(e){}
}
function scheduleAt(utcTs){
  const now = Date.now();
  const delta = (dSRV!==null ? dSRV : dUTC);
  const ms = Math.max(0, utcTs - (now + delta));
  return setTimeout(()=>{ beep(); }, ms);
}
function scheduleSet(kstMs){
  timers.forEach(clearTimeout); timers=[];
  if (cdTimer){ clearInterval(cdTimer); cdTimer=null; }
  const targetUTC = kstMs - 9*3600*1000;
  [180,120,60,10,3,1,0].forEach(sec=>timers.push(scheduleAt(targetUTC - sec*1000)));
  cdTimer = setInterval(()=>{
    const nowRef = Date.now() + (dSRV!==null? dSRV : dUTC);
    const left = targetUTC - nowRef;
    const sign = left>=0?'-':'+';
    const s = Math.floor(Math.abs(left)/1000);
    const ms = Math.abs(left)%1000;
    $('#countdown').textContent = `T${sign}${s}.${String(ms).padStart(3,'0')}s`;
    if (left < -3000){ clearInterval(cdTimer); cdTimer=null; }
  }, 100);
}

// ---- Tap-only UI ----
let sel = { day: 'today', hour: null, minute: null, second: 0 };

function renderHours(){
  const box = $('#hours'); box.innerHTML='';
  for (let h=0; h<24; h++){
    const b = document.createElement('button');
    b.textContent = String(h).padStart(2,'0');
    b.addEventListener('click', ()=>{ sel.hour=h; updateActive(box, b); reflect(); });
    box.appendChild(b);
  }
}
function renderMinutes(){
  const box = $('#minutes'); box.innerHTML='';
  const mins = [0,5,10,15,20,25,30,35,40,45,50,55];
  mins.forEach(m=>{
    const b = document.createElement('button');
    b.textContent = String(m).padStart(2,'0');
    b.addEventListener('click', ()=>{ sel.minute=m; updateActive(box, b); reflect(); });
    box.appendChild(b);
  });
}
function renderSeconds(){
  const box = $('#seconds'); box.innerHTML='';
  [0,10,30].forEach(s=>{
    const b = document.createElement('button');
    b.className='chip';
    b.textContent = String(s).padStart(2,'0');
    b.addEventListener('click', ()=>{ sel.second=s; updateActive(box, b); reflect(); });
    box.appendChild(b);
  });
}
function updateActive(container, b){
  container.querySelectorAll('button').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');
}
function reflect(){
  if (sel.hour===null || sel.minute===null){ $('#summary').textContent='시/분을 선택하세요'; return; }
  const base = new Date(Date.now() + dUTC);
  const y = base.toLocaleString('en-CA',{timeZone:'Asia/Seoul',year:'numeric'});
  const mo = base.toLocaleString('en-CA',{timeZone:'Asia/Seoul',month:'2-digit'});
  const da = base.toLocaleString('en-CA',{timeZone:'Asia/Seoul',day:'2-digit'});
  let d = `${y}-${mo}-${da}`;
  if (sel.day==='tomorrow'){
    const dt = new Date(Date.parse(`${d}T00:00:00+09:00`) + 24*3600*1000);
    d = dt.toISOString().slice(0,10);
  }
  const hh = String(sel.hour).padStart(2,'0');
  const mm = String(sel.minute).padStart(2,'0');
  const ss = String(sel.second).padStart(2,'0');
  $('#summary').textContent = `${d} ${hh}:${mm}:${ss}`;
}
function usePreset(act){
  const base = new Date(Date.now() + dUTC);
  const baseMs = base.getTime() + 9*3600*1000;
  if (act==='nextTop'){
    const next = Math.ceil((baseMs+1)/3600000)*3600000;
    applyKstMs(next);
  }else if (act==='plus3m'){
    applyKstMs(baseMs + 3*60000);
  }else if (act==='plus1m'){
    applyKstMs(baseMs + 60000);
  }else if (act==='plus10s'){
    applyKstMs(baseMs + 10000);
  }
}
function applyKstMs(ms){
  const d = new Date(ms);
  const y = d.toISOString().slice(0,10);
  const hh = String(d.getUTCHours()+9).padStart(2,'0');
  const mm = String(d.getUTCMinutes()).padStart(2,'0');
  const ss = String(d.getUTCSeconds()).padStart(2,'0');
  $('#summary').textContent = `${y} ${hh}:${mm}:${ss}`;
}

$('#day-today').addEventListener('click',()=>{ sel.day='today'; toggleDay(); reflect(); });
$('#day-tomorrow').addEventListener('click',()=>{ sel.day='tomorrow'; toggleDay(); reflect(); });
function toggleDay(){
  $('#day-today').classList.toggle('on', sel.day==='today');
  $('#day-tomorrow').classList.toggle('on', sel.day==='tomorrow');
}

document.querySelectorAll('.presets .chip').forEach(b=>b.addEventListener('click', ()=>usePreset(b.dataset.act)));

document.getElementById('reserve').addEventListener('click', ()=>{
  const txt = $('#summary').textContent.trim();
  if (!/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}$/.test(txt)){ $('#countdown').textContent='시/분/초를 먼저 선택'; return; }
  const kstMs = Date.parse(txt.replace(' ','T') + '+09:00');
  scheduleSet(kstMs);
});

document.getElementById('host-btn').addEventListener('click', ()=>{
  const host = $('#host-input').value.trim();
  if (!host){ $('#host-status').textContent = '도메인을 입력하세요'; return; }
  startServer(host);
});

function parseHostParam(){
  const p = new URLSearchParams(location.search);
  const host = p.get('host');
  if (host){ $('#host-input').value = host; startServer(host); }
}

// init UI
function init(){
  renderHours(); renderMinutes(); renderSeconds();
  toggleDay(); reflect();
}
syncUTC(); parseHostParam(); init(); requestAnimationFrame(tick);
