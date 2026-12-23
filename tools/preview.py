"""Six stills for preview.jpg: python3 tools/preview.py (needs the page served on port 8770)."""
import json, subprocess, sys, cv2
G = "const B=i=>document.querySelector('#bar').children[i].click(), A=i=>document.querySelectorAll('#acts button')[i].click(), till=(f,m=40000)=>{let i=0;while(!f()&&i++<m)app.run2(1/60);}, film=n=>{for(let k=0;k<n;k++){app.run2(1/30);view.size(240,150);view.frame(sim.view(),cam,look,1/30*sim.rate);}}, h=sim.hunt;"
S = [dict(js=G + "B(5); cam.dist=cam.want.dist=250; cam.auto=0; sim.shove(1.25,0.5,0.12); app.run2(5.2)", step=0.02),
     dict(js=G + "B(1); till(()=>sim.sl.amp<0.6); till(()=>app.dir.shot==='climb'&&h.state==='attack'&&h.tt>2.2&&cam.el<-0.86)", step=0.02),
     dict(js=G + "till(()=>h.state==='air'&&h.held&&sim.sp.p[1]>0.3); film(24); app.dir.stop(); cam.focus=[...sim.st.p]; cam.focus[1]=0.9; cam.cut({dist:8,el:0.16})", step=0.02),
     dict(js=G + "app.dir.start(); till(()=>h.state==='carry'&&app.dir.shot==='under',4000); app.run2(0.8)", step=0.02),
     dict(js=G + "B(2); app.run2(3); A(0); till(()=>h.state==='bait'&&!(h.away>0)&&h.tt>1&&h.bait?.bag); app.run2(0.6)", step=0.02),
     dict(js=G + "B(8); A(1); life.show.scent=false; cam.cut({az:Math.atan2(-sim.st.f[0],-sim.st.f[2])+1.2,el:0.02,dist:8}); for(let k=0;k<70;k++){ app.run2(1/20); life.drift(1/20,sim.sl.amp,look.night); }", step=0.02)]
subprocess.run([sys.executable, 'tools/shots.py', '/tmp/preview.jpg', json.dumps(S), '960', '600', '3'], check=True)
im = cv2.imread('/tmp/preview.jpg'); cv2.imwrite('preview.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 86]); print(im.shape)
