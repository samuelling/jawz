"""Plain model views: views.py out.jpg mesh,mesh 'x,y,z,tx,ty,tz,fov,jaw; ...' [clay] [dir] [cols] [W] [H]"""
import asyncio, sys, cv2, numpy as np
from playwright.async_api import async_playwright
out, m, shots = sys.argv[1], sys.argv[2], [[float(x) for x in s.split(',')] for s in sys.argv[3].split(';')]
clay = sys.argv[4] if len(sys.argv) > 4 else '0'; d = sys.argv[5] if len(sys.argv) > 5 else '../assets'; cols = int(sys.argv[6]) if len(sys.argv) > 6 else 2; W = int(sys.argv[7]) if len(sys.argv) > 7 else 1000; H = int(sys.argv[8]) if len(sys.argv) > 8 else 560
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]); pg = await b.new_page(viewport={"width": W, "height": H}); errs = []
        pg.on("console", lambda e: errs.append(e.text[:500]) if e.type == "error" else None); pg.on("pageerror", lambda e: errs.append(str(e)[:500]))
        await pg.goto(f"http://localhost:8770/tools/view.html?m={m}&clay={clay}&dir={d}&w={W}&h={H}"); await pg.wait_for_function("window.ready===true", timeout=60000); ims = []
        for i, v in enumerate(shots):
            await pg.evaluate(f"window.shot({','.join(map(str, v))})"); await pg.screenshot(path=f"/tmp/v{i}.jpg", type="jpeg", quality=88); ims.append(cv2.imread(f"/tmp/v{i}.jpg"))
        while len(ims) % cols: ims.append(np.zeros_like(ims[0]))
        cv2.imwrite(out, np.vstack([np.hstack(ims[i:i + cols]) for i in range(0, len(ims), cols)]), [cv2.IMWRITE_JPEG_QUALITY, 88]); print("errors:", errs[:4]); await b.close()
asyncio.run(main())
