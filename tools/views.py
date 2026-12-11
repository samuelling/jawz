import asyncio, sys, cv2, numpy as np
from playwright.async_api import async_playwright
m = sys.argv[1] if len(sys.argv) > 1 else 'shark'; out = sys.argv[2] if len(sys.argv) > 2 else '/tmp/views.jpg'
V = {'shark': [(-0.08, 0.05, 1.9, -0.08, 0, 0, 30), (0.9, 0.35, 0.9, 0.0, 0, 0, 30), (0.62, -0.10, 0.22, 0.32, -0.01, 0, 30), (0.52, -0.22, 0.06, 0.34, -0.03, 0, 30), (-0.08, 1.9, 0.01, -0.08, 0, 0, 30), (-0.75, 0.1, 0.45, -0.45, 0, 0, 30)],
     'seal': [(-0.08, 0.05, 1.9, -0.08, 0, 0, 30), (0.9, 0.35, 0.9, 0.0, 0, 0, 30), (-0.08, 1.9, 0.01, -0.08, 0, 0, 30), (0.75, 0.0, 0.3, 0.3, 0, 0, 30)]}[m]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width":1100,"height":620}); errs=[]
        pg.on("console", lambda e: errs.append(e.text) if e.type=="error" else None); pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto(f"http://localhost:8770/tools/view.html?m={m}&jaw={sys.argv[3] if len(sys.argv)>3 else 0}")
        await pg.wait_for_function("window.ready===true", timeout=60000); ims=[]
        for i,v in enumerate(V):
            await pg.evaluate(f"window.shot({','.join(map(str,v))})"); await pg.screenshot(path=f"/tmp/v{i}.jpg", type="jpeg", quality=80); ims.append(cv2.imread(f"/tmp/v{i}.jpg"))
        rows=[np.hstack(ims[i:i+2]) for i in range(0,len(ims),2)]; cv2.imwrite(out, cv2.resize(np.vstack(rows), None, fx=0.75, fy=0.75), [cv2.IMWRITE_JPEG_QUALITY, 82]); print("errors:", errs[:4]); await b.close()
asyncio.run(main())
