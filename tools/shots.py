import asyncio, sys, cv2, numpy as np, json
from playwright.async_api import async_playwright
# usage: shots.py out.jpg '<json list of shots>'   each shot: {"js": "...", "ticks": n}
out = sys.argv[1]; shots = json.loads(sys.argv[2]); W, H = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (960, 600)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width":W,"height":H}); errs=[]
        pg.on("console", lambda e: errs.append(e.text[:600]) if e.type in ("error",) else None); pg.on("pageerror", lambda e: errs.append("PE "+str(e)[:600]))
        await pg.goto("http://localhost:8770/index.html")
        try: await pg.wait_for_function("window.__ready===true", timeout=90000)
        except Exception as e: print("not ready", errs[:6]); await b.close(); return
        await pg.evaluate("window.__manual = true; window.__t = performance.now(); document.getElementById('guide').style.display = window.__hide ? 'none' : ''")
        await pg.wait_for_timeout(300); ims=[]
        for i, sh in enumerate(shots):
            if sh.get("js"): await pg.evaluate(sh["js"])
            for _ in range(sh.get("ticks", 2)): await pg.evaluate(f"window.__t += {sh.get('dt', 33)}; window.__tick(window.__t)")
            if sh.get("hide", True): await pg.evaluate("for (const id of ['guide','hud','shop']) document.getElementById(id).style.visibility='hidden'")
            else: await pg.evaluate("for (const id of ['guide','hud','shop']) document.getElementById(id).style.visibility=''")
            await pg.screenshot(path=f"/tmp/s{i}.jpg", type="jpeg", quality=85); ims.append(cv2.imread(f"/tmp/s{i}.jpg"))
            if sh.get("print"): print(i, await pg.evaluate(sh["print"]))
        cols = 2 if len(ims) > 1 else 1
        while len(ims) % cols: ims.append(np.zeros_like(ims[0]))
        rows=[np.hstack(ims[i:i+cols]) for i in range(0,len(ims),cols)]; big=np.vstack(rows)
        f = min(1.0, 1900/big.shape[1]); cv2.imwrite(out, cv2.resize(big, None, fx=f, fy=f, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 86]); print("errors:", errs[:5]); await b.close()
asyncio.run(main())
