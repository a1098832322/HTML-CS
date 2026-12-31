"""Independent read-only browser check; invoke from the team root."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

root = Path('docs/evidence')
with sync_playwright() as p:
    browser = p.chromium.launch(timeout=10000)
    page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
    page.set_default_timeout(5000)
    page.goto(Path('game.html').resolve().as_uri()+'?seed=43', timeout=10000)
    page.get_by_test_id('start').click()
    page.wait_for_function('window.__gameState().mapReady')
    read = '''() => {
      const b = BOTS.bots[0], c = camCur.pos;
      const v = camCur.target.map((n,i) => n-c[i]);
      const unit = v.map(n => n / Math.hypot(...v));
      const botHit = BOTS.raycast(...c,...unit,80);
      const wall = ARENA.raycastWorld(...c,...c.map((n,i)=>n+80*unit[i]));
      const hit = botHit ? c.map((n,i)=>n+botHit.t*unit[i]) : null;
      const torso = { center:[b.x,b.y+1.25,b.z], half:[0.25,0.24,0.14] };
      const t = (b.x-c[0])/unit[0];
      const atBotX = c.map((n,i)=>n+t*unit[i]);
      const r = document.querySelector('#hud-crosshair').getBoundingClientRect();
      return {state:window.__gameState(), origin:c.slice(), aim:unit, bot:[b.x,b.y,b.z,b.yawDeg],
              botDistance:botHit?.t, hit, wallDistance:wall < 0 ? null : wall*80,
              torso, atBotX, hud:[r.x,r.y]};
    }'''
    before = page.evaluate(read)
    frame = page.screenshot(timeout=5000)
    after = page.evaluate(read)
    browser_version = browser.version
    browser.close()

assert before['state'] == after['state'], (before, after)
assert before['state']['round'] == 'playing' and before['state']['hp'] == 100 and before['state']['botHp'] > 0
assert before['bot'][:3] == after['bot'][:3] and before['aim'] == after['aim']
assert before['botDistance'] > 0
assert before['wallDistance'] is None or before['wallDistance'] > before['botDistance']
# Rotation about the vertical axis does not change the inscribed horizontal disk.
d = [abs(x-y) for x,y in zip(before['atBotX'], before['torso']['center'])]
assert (d[0]**2+d[2]**2)**0.5 < min(before['torso']['half'][::2])
assert d[1] < before['torso']['half'][1]

image = Image.open(BytesIO(frame)).convert('RGB')
w,h = image.size
cx,cy = w//2,h//2
assert before['hud'] == [cx,cy]
get = lambda x,y: image.getpixel((x,y))
white = lambda r,g,b: min(r,g,b) >= 220 and max(r,g,b)-min(r,g,b) < 25
red = lambda r,g,b: r >= 125 and r > 1.48*g and r > 1.35*b
assert sum(white(*get(x,y)) for x in (cx-1,cx) for y in (cy-1,cy)) >= 3
# Extract actual pixels around the reticle, including distinct visor and chest bands.
rows = {y-cy:sum(red(*get(x,y)) for x in range(cx-38,cx+39)) for y in range(cy-85,cy+12)}
# Require separate visible red visor and chest bands bracketing the white center.
assert sum(rows[y] >= 15 for y in range(-45,-22)) >= 8, rows
assert sum(rows[y] >= 15 for y in range(6,12)) >= 4, rows
for offset in (-39,9):
    assert all(any(red(*get(x,cy+offset)) for x in side)
               for side in (range(cx-14,cx-4), range(cx+4,cx+14)))
bands = [[y,n] for y,n in rows.items() if n>=5]
print(json.dumps(dict(browser=browser_version, image_size=[w,h], frame_sha256=sha256(frame).hexdigest(),
          game_sha256=sha256(Path('game.html').read_bytes()).hexdigest(), before=before, after=after,
          red_rows_relative_to_crosshair=bands,
          center_rgb=[[get(x,y) for x in (cx-1,cx)] for y in (cy-1,cy)]), indent=2))
(root/'A3-seed43-initial-viewport-attempt5.png').write_bytes(frame)
# Lossless integer zoom, no overlays or changes to the captured pixels.
image.crop((cx-54,cy-76,cx+54,cy+126)).resize((324,606),Image.Resampling.NEAREST).save(root/'A3-seed43-center-crop-attempt5.png')
