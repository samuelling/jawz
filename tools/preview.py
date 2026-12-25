"""Six stills for preview.jpg: python3 tools/preview.py (needs the page served on port 8770)."""
import json, subprocess, sys, cv2
G = """const B=n=>[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length).find(b=>b.textContent.startsWith(n)).click(), till=(f,m=40000)=>{let i=0;while(!f()&&i++<m)app.run2(1/60);},
 film=n=>{for(let k=0;k<n;k++){app.run2(1/30);view.size(240,150);view.frame(sim.view(),cam,look,1/30*sim.rate);}}, h=sim.hunt, c=app.care,
 adopt=k=>{if(c.on) app.mode('sim'); localStorage.clear(); c.pet=null; app.mode('pet'); document.querySelector('#name').value='Olive'; B(k); B('Meet');},
 at=(da,d,el)=>{const f=sim.st.f; c.follow.hold=1e9; c.follow.mul=d/c.follow.auto; cam.want.az=cam.az=Math.atan2(f[0],f[2])+da; cam.want.el=cam.el=el; cam.want.dist=cam.dist=d; cam.sh=null; cam.fresh=true;};"""
MID = "cam.off=[0,0]; cam.shift=[0,0];"
S = [dict(js=G + "app.mode('sim'); app.mine(); cam.cut({dist:235,el:0.13,az:0.30}); sim.shove(0.78,0.30,0.07); app.run2(4.6);" + MID, step=0.02),
     dict(js=G + "adopt('Grown'); app.run2(9); c.face(); app.run2(6); at(0.72,0.30*sim.P.TL,0.02);" + MID, step=0.02),
     dict(js=G + "adopt('Newborn'); app.run2(6); c.face(); app.run2(6); c.feed(); till(()=>sim.pet.st==='eat',12000); till(()=>sim.pet.mouthful,6000); app.run2(0.12); at(0.95,0.52*sim.P.TL,0.04);" + MID, step=0.02),
     dict(js=G + "app.open('reef'); app.run2(4); B('A crab'); app.run2(8); cam.want.az=cam.az=cam.az+0.9; cam.want.dist=cam.dist=1.15; cam.auto=0;" + MID, step=0.02),
     dict(js=G + "app.mode('sim'); app.from('auto'); till(()=>h.state==='air'&&h.held&&sim.sp.p[1]>1.1); film(12); app.mine(); cam.focus=[...sim.st.p]; cam.focus[1]+=0.7; cam.cut({dist:6.2,el:0.10});" + MID, step=0.02),
     dict(js=G + "app.mode('sim'); app.mine(); app.open('tank'); const l=document.querySelectorAll('.dial input')[1]; l.value=0; l.oninput(); app.run2(4); app.mine(); cam.cut({az:Math.atan2(-sim.st.f[0],-sim.st.f[2])+1.2,el:0.02,dist:7}); for(let k=0;k<70;k++){ app.run2(1/20); life.drift(1/20,sim.sl.amp,look.night); }" + MID, step=0.02)]
pick = [int(a) for a in sys.argv[1:]] or range(6)
subprocess.run([sys.executable, 'tools/shots.py', '/tmp/preview.jpg', json.dumps([S[i] for i in pick]), '960', '600', '3', '--pet', '--each'], check=True)
if len(pick) == 6: im = cv2.imread('/tmp/preview.jpg'); cv2.imwrite('preview.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 86]); print(im.shape)
