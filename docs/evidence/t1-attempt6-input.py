"""Real file:// input regression; run from the team workspace root."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

READ = '''(point) => {
  const {pos, target, fov} = camCur;
  const V = M4.lookAt(pos, target, [0, 1, 0]);
  const M = M4.mul(M4.perspective(fov, innerWidth / innerHeight, NEAR, FAR), V);
  point ??= target.slice();
  const [x,y,z] = point;
  const sx = (M[0]*x + M[4]*y + M[8]*z + M[12]) / (M[3]*x + M[7]*y + M[11]*z + M[15]);
  return {point, sx, right:[V[0],V[8]], state:window.__gameState(),
          locked:document.pointerLockElement === canvas};
}'''

with sync_playwright() as p:
    browser = p.chromium.launch(timeout=10000)
    results = []
    for key, sign in [('a', -1), ('d', 1), ('mouse-left', -1), ('mouse-right', 1)]:
        page = browser.new_page(viewport={'width':1280,'height':720})
        page.set_default_timeout(5000)
        page.goto(Path('game.html').resolve().as_uri()+'?seed=43', timeout=10000)
        page.get_by_test_id('start').click()
        page.wait_for_function('window.__gameState().mapReady')
        page.wait_for_function('''() => {
            const s = window.__gameState(), f = PLAYER.forward();
            return camCur.pos[0] === s.x && camCur.pos[2] === s.z &&
                Math.abs(camCur.target[2]-camCur.pos[2]-12*f[2]) < 1e-6;
        }''')
        before = page.evaluate(READ, None)
        frame = page.get_by_test_id('viewport').screenshot()
        if len(key) == 1:
            page.keyboard.down(key)
            page.wait_for_function('a => {const b=window.__gameState(); return Math.hypot(b.x-a.x,b.z-a.z)>.22}', arg=before['state'])
            page.keyboard.up(key)
        else:
            page.mouse.move(640, 360)
            page.mouse.down(button='right')
            for i in range(1, 5):
                page.mouse.move(640+sign*12*i, 360)
            page.mouse.up(button='right')
            page.wait_for_function('a => {const d=camCur.target.map((n,i)=>n-a[i]); return Math.abs(d[2])>.2}', arg=before['point'])
        after = page.evaluate(READ, before['point'])
        changed = frame != page.get_by_test_id('viewport').screenshot()
        a, b = before['state'], after['state']
        lateral = (b['x']-a['x'])*before['right'][0] + (b['z']-a['z'])*before['right'][1]
        shift = after['sx']-before['sx']
        ok = changed and b['round']=='playing' and shift*sign < -.008 and (lateral*sign>.18 if len(key)==1 else abs(lateral)<.005)
        results.append(dict(input=key, lateral=lateral, landmark_ndc_shift=shift, locked=after['locked'], canvas_changed=changed, passed=ok))
        page.close()
    browser.close()
print(json.dumps(results, indent=2), flush=True)
assert all(r['passed'] for r in results), 'Horizontal input does not match the camera projection'
