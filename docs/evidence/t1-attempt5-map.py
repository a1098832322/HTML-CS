"""Run from team root: python3 docs/evidence/t1-attempt5-map.py"""
from pathlib import Path
import difflib
import hashlib
import json
import re


def digest(data):
    return hashlib.sha256(data).hexdigest()


def span(data, start, end):
    lines = data.splitlines(keepends=True)
    return b''.join(lines[start-1:end]).strip(b'\n')


def locate(data, needle):
    assert data.count(needle) == 1, needle[:150]
    idx = data.index(needle)
    return [data.count(b'\n', 0, idx)+1, data.count(b'\n', 0, idx+len(needle))+1]


source, old, live = [Path(p).read_bytes() for p in ('雨夜听雨园.html', '雨夜听雨园-CS.html', 'game.html')]
assert f'const sourceSha256 = "{digest(source)}"'.encode() in live
style = re.search(rb'<style>(.*?)</style>', old, re.S)[1]
locate(live, style)
names = re.findall(rb'<script src="(game/[^"]+)"></script>', old)
assert len(names) == len(set(names)) == 15
modules = []
for name in names:
    path = Path(name.decode())
    data = path.read_bytes().strip(b'\n')
    header = data.split(b'\n', 1)[0]
    location = re.search(rb'<script>\n+(?:[^\n]*\n)?(' + re.escape(header) + rb'\n.*?)\n*</script>', live, re.S)
    assert location, path
    block = location[1]
    equal = data == block
    lines = locate(live, block)
    assert equal or difflib.SequenceMatcher(None, data.splitlines(), block.splitlines(), autojunk=False).ratio() > .5, path
    modules.append(dict(old=str(path), live_lines=lines, equal=equal, original_map_exact=data in source,
                        old_sha256=digest(data), inline_sha256=digest(block),
                        matching_lines=sum(m.size for m in difflib.SequenceMatcher(None, data.splitlines(), block.splitlines(), autojunk=False).get_matching_blocks()),
                        old_lines=len(data.splitlines()), inline_lines=len(block.splitlines())))

regions = {}
for key, spans in {'garden_walls_and_moon_gate': [(4158,4159), (4174,4178)],
                   'convenience_east_of_garden': [(4329,4334), (4360,4382)]}.items():
    regions[key] = [dict(original_lines=[a,b], live_lines=locate(live, text),
                         sha256=digest(text), excerpt=text.decode())
                    for a,b in spans if (text := span(source,a,b))]
bridges = {}
for key, a, b in [('garden_collision',7234,7239), ('store_collision',7270,7281),
                  ('active_collision',7364,7371), ('player_move',7672,7683),
                  ('geometry_build',7107,7108), ('world_draw',6962,6963), ('scene_boot',9433,9433)]:
    text = span(live,a,b)
    bridges[key] = dict(lines=locate(live,text), excerpt=text.decode())
assert "'moon-gate-wall-a'" in bridges['garden_collision']['excerpt']
assert "'conv-diag-b'" in bridges['store_collision']['excerpt']
assert 'pointInCollider' in bridges['active_collision']['excerpt']
assert 'ARENA.blocked' in bridges['player_move']['excerpt']
assert all(x in bridges['geometry_build']['excerpt'] for x in ('buildGarden(', 'buildConvenience('))
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser = p.chromium.launch(timeout=10000)
    page = browser.new_page()
    page.goto(Path('game.html').resolve().as_uri()+'?seed=43', timeout=10000)
    page.get_by_test_id('start').click(timeout=5000)
    page.wait_for_function('window.__gameState().mapReady',timeout=5000)
    probes = page.evaluate('''() => {
        const A = window.ARENA;
        const Q = {
            garden_east_wall: [-3.5,-13], garden_moon_gate: [-3.5,-7.6],
            garden_flank: [-3.5,-9.5], store_north_wall: [8,-6.74],
            store_diagonal_wall: [7.5,-0.2], store_diagonal_door: [6.6,-1.1],
            store_inside: [7.1,-1.6], store_shelf: [7,-4.4]
        };
        return {radius:A.RADIUS, probes:Object.fromEntries(Object.entries(Q).map(([k,[x,z]])=>[k,{x,z,blocked:A.blocked(x,z)}]))};
    }''')
    assert {k:d['blocked'] for k,d in probes['probes'].items()} == dict(
        garden_east_wall=True, garden_moon_gate=False, garden_flank=True, store_north_wall=True,
        store_diagonal_wall=True, store_diagonal_door=False, store_inside=False, store_shelf=True), probes
    browser.close()
print(json.dumps(dict(game_sha256=digest(live), source_sha256=digest(source), old_entry_sha256=digest(old),
                      reused_style=dict(live_lines=locate(live,style),sha256=digest(style)),
                      regions=regions, live_connections=bridges, legacy_modules=modules,
                      chromium_collision=probes), ensure_ascii=False, indent=2))
