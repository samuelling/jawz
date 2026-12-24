"""Headless stills: shots.py out.jpg '[{"js":"...","step":1.0}, ...]' [W H] [cols]. Each shot runs js, steps the simulation, draws one frame."""
import asyncio, sys, json, base64, cv2, numpy as np, time
from playwright.async_api import async_playwright
out, shots = sys.argv[1], json.loads(sys.argv[2]); W, H = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (800, 480); cols = int(sys.argv[5]) if len(sys.argv) > 5 else 2
async def main():
    async with async_playwright() as p:
        phone = '--phone' in sys.argv; b = await (p.webkit.launch() if '--webkit' in sys.argv else p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])); pg = await b.new_page(viewport={"width": W, "height": H}, **(dict(is_mobile=True, has_touch=True, device_scale_factor=1) if phone else {})); errs = []
        pg.on("console", lambda e: errs.append(e.text[:1500]) if e.type in ("error", "warning") else None); pg.on("pageerror", lambda e: errs.append("PE " + str(e)[:1500]))
        await pg.goto("http://localhost:8770/index.html?test=1&plank=256" + ('' if '--rough' in sys.argv else '&calm=1') + ('&pet=1' if '--pet' in sys.argv else ''))
        try: await pg.wait_for_function("window.ready===true||window.fail", timeout=120000)
        except Exception: print("not ready"); print("\n".join(errs[:8])); return
        f = await pg.evaluate("window.fail||''")
        if f: print("FAIL", f[:3000]); return
        ims = []
        for i, s in enumerate(shots):
            t = time.time(); r = await pg.evaluate("async ([js,step,w,h,pr,ui])=>{ const {sim,look,cam,view,life}=app; if(js) await (0,eval)('(async()=>{const {sim,look,cam,view,life}=app;'+js+'})()'); if(step) (app.run2||app.run)(step); const u=app.draw(w,h); if(ui){ await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); } return [u, pr?String((0,eval)('(()=>{const {sim,look,cam,view,life}=app;return '+pr+'})()')):'']; }", [s.get("js", ""), s.get("step", 0), W, H, s.get("print", ""), bool(s.get("ui"))])
            if s.get('ui'): await pg.wait_for_timeout(400); im = cv2.imdecode(np.frombuffer(await pg.screenshot(type='jpeg', quality=92), np.uint8), 1)
            else: im = cv2.imdecode(np.frombuffer(base64.b64decode(r[0].split(",")[1]), np.uint8), 1)
            ims.append(im); print(i, f"{time.time()-t:.1f}s", r[1], (await pg.title())[:300] if "--title" in sys.argv else "")
            if '--each' in sys.argv: cv2.imwrite(out.replace('.jpg', f'_{i}.jpg'), im, [cv2.IMWRITE_JPEG_QUALITY, 92])
        c = min(cols, len(ims))
        while len(ims) % c: ims.append(np.zeros_like(ims[0]))
        big = np.vstack([np.hstack(ims[i:i + c]) for i in range(0, len(ims), c)]); f = min(1.0, 1960 / big.shape[1]); cv2.imwrite(out, cv2.resize(big, None, fx=f, fy=f, interpolation=cv2.INTER_AREA) if f < 1 else big, [cv2.IMWRITE_JPEG_QUALITY, 90]); print("log:", errs[:6]); await b.close()
asyncio.run(main())
