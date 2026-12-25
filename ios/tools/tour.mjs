// node ios/tools/tour.mjs [short]  ->  the steps for a simulator run, as JSON (see Jawz/SelfCheck.swift)
// Each step: a bit of script to run in the page, how long to wait before the picture is taken, and whether to turn the device first.
const till = (test, s = 60) => `{const t=performance.now();while(!(${test})){if(performance.now()-t>${s * 1000})throw new Error('waited ${s} s for '+${JSON.stringify(test)});await new Promise(r=>setTimeout(r,100))}}`;
const rest = s => `await new Promise(r=>setTimeout(r,${s * 1000}));`;
// frames actually drawn over two seconds, the longest wait between two, and where the page stands
const pace = `let n=0,go=true,w=0,l=performance.now();const f=()=>{n++;const q=performance.now();w=Math.max(w,q-l);l=q;if(go)requestAnimationFrame(f)};requestAnimationFrame(f);const t0=performance.now();${rest(2)}go=false;const fps=+(n/((performance.now()-t0)/1000)).toFixed(1);`;
const tell = `if(app.view.G.gl.isContextLost())throw new Error('the graphics are gone');return JSON.stringify({fps,worst:Math.round(w),sec:document.body.dataset.sec,scale:app.scale().map(v=>+(+v).toFixed(2)),canvas:[document.getElementById('c').width,document.getElementById('c').height],size:[innerWidth,innerHeight],pet:app.care.pet&&[app.care.pet.s.name,+app.care.pet.s.L.toFixed(2),app.care.pet.s.fed],t:+app.sim.time.toFixed(1),err:app.view.G.gl.getError()})`;
const press = t => `{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(t)}&&b.offsetParent);if(!b)throw new Error('no button '+${JSON.stringify(t)}+' among '+[...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim()).join(' | '));b.click()}`;
const awake = `document.body.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',bubbles:true}));`;       // as if the screen had just been touched: the interface comes back
const open = id => awake + `{const h=[...document.querySelectorAll('.head')].find(h=>h.textContent.trim().startsWith(${JSON.stringify(id)}));if(!h)throw new Error('no section '+${JSON.stringify(id)});if(document.body.classList.contains('shut')||!h.closest('.sec').classList.contains('open'))h.click()}`;
const shut = `if(!document.body.classList.contains('shut')){const h=document.querySelector('.sec.open .head');h&&h.click()}`;
const from = (v, s = 5) => awake + shut + `app.mine();app.from(${JSON.stringify(v)});` + rest(s) + pace + tell, name = (n, L) => `app.care.adopt(${JSON.stringify(n)},'f',${L});`;
const heard = `app.snd.set(true);${till('app.snd.cx&&app.snd.cx.state==="running"', 20)}${rest(3)}const an=app.snd.cx.createAnalyser();an.fftSize=32768;app.snd.out.connect(an);${rest(1.6)}const x=new Float32Array(32768);an.getFloatTimeDomainData(x);let e=0,p=0;for(const v of x){e+=v*v;p=Math.max(p,Math.abs(v))}return JSON.stringify({state:app.snd.cx.state,rate:app.snd.cx.sampleRate,out:[+Math.sqrt(e/x.length).toFixed(4),+p.toFixed(3)]})`;
const long = [
  { name: 'start', js: till('window.ready===true||window.fail', 150) + `if(window.fail)throw new Error(window.fail);const g=app.view.G.gl,x=g.getExtension('WEBGL_debug_renderer_info');await document.fonts.ready;` + rest(2) + pace + `return JSON.stringify({fps,app:{...JAWZ,kept:Object.keys(JAWZ.kept)},origin:location.origin,safe:isSecureContext,gl:x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'',ext:['EXT_color_buffer_float','EXT_color_buffer_half_float','OES_texture_float_linear','EXT_texture_filter_anisotropic'].filter(k=>g.getExtension(k)),err:g.getError(),lost:g.isContextLost(),inset:['top','right','bottom','left'].map(k=>{const d=document.createElement('i');d.style.cssText='position:fixed;padding-top:env(safe-area-inset-'+k+')';document.body.append(d);const v=getComputedStyle(d).paddingTop;d.remove();return v}),fonts:[...document.fonts].map(f=>f.status),size:[innerWidth,innerHeight,devicePixelRatio],hand:document.body.classList.contains('hand'),files:performance.getEntriesByType("resource").length,rehearsed:app.rehearsed,took:Math.round(performance.now()),agent:navigator.userAgent})` },
  { name: 'named', js: `document.getElementById('name').value='Ida';document.getElementById('name').dispatchEvent(new Event('input',{bubbles:true}));` + press('Meet the pup') + till(`app.care.pet`, 5) + rest(9) + pace + tell },
  { name: 'feed', js: open('Feed') + rest(1.2) + `return document.getElementById('body').getBoundingClientRect().height/innerHeight` },
  { name: 'fed', js: `app.care.feed();` + till(`app.care.pet.s.fed>0`, 90) + rest(0.4) + pace + tell },
  ...['Play', 'Learn', 'Reef', 'Growth'].map(s => ({ name: s.toLowerCase(), js: open(s) + rest(2) + `return +(document.getElementById('body').getBoundingClientRect().height/innerHeight).toFixed(2)` })),
  ...['her', 'close', 'reef', 'tank', 'hall'].map(v => ({ name: 'from-' + v, js: from(v) })),
  { name: 'menu', js: awake + `document.getElementById('more').click();` + rest(0.6) + `return [...document.querySelectorAll('#rest button')].filter(b=>b.offsetParent).map(b=>b.textContent).join(' | ')` },
  { name: 'what', js: `document.getElementById('more').click();document.getElementById('what').click();` + rest(0.8) + `return 1` },
  { name: 'sound', js: `document.querySelector('#about .x').click();` + heard },
  { name: 'saved', js: `app.down();` + rest(0.5) + `return JSON.stringify([Object.entries(JAWZ.kept).map(([k,v])=>[k,v&&v.length]),app.care.pet.ahead()])` },
  { name: 'grown', js: name('Ida', 4) + rest(8) + pace + tell },
  { name: 'whale', js: `const q=app.care.ahead(3);app.care.letIn(q);` + till('app.sim.whale&&app.sim.whale.st==="float"', 40) + rest(6) + pace + tell },
  { name: 'biting', js: till('app.sim.whale.ph==="hold"&&app.sim.whale.g>4&&!(app.sim.whale.taste>0)', 140) + pace + tell },
  { name: 'simulator', js: `document.getElementById('m-sim').click();` + rest(6) + shut + pace + tell },
  { name: 'seals', js: from('seals') },
  { name: 'side-simulator', turn: 'side', js: till('innerWidth>innerHeight', 20) + rest(2) + awake + rest(1) + pace + tell },
  { name: 'side-pet', js: awake + `document.getElementById('m-pet').click();` + rest(6) + pace + tell },
  { name: 'side-feed', js: open('Feed') + rest(1.2) + `return 1` },
  { name: 'back-up', turn: 'up', js: till('innerWidth<innerHeight', 20) + rest(2) + `return JSON.stringify([innerWidth,innerHeight,document.getElementById('c').width])` },
];
// on an iPad: no turning, because the windows of iPadOS 26 take no orders about it (TouchTests turns the device itself instead)
const pick = ['start', 'named', 'feed', 'from-close', 'from-hall', 'what', 'grown', 'whale', 'simulator', 'seals'], ipad = { what: s => s.replace("document.getElementById('more').click();", ''), grown: s => `document.querySelector('#about .x').click();` + s };
console.log(JSON.stringify(process.argv[2] === 'short' ? long.filter(s => pick.includes(s.name)).map(s => ({ ...s, js: (ipad[s.name] ?? (x => x))(s.js) })) : long));
