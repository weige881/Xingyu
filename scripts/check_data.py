"""Check the public catalog offline without touching user configuration."""
from pathlib import Path
import collections, json, re
from urllib.parse import urlparse

root=Path(__file__).resolve().parents[1]
def load(name):
    return json.loads((root / 'data' / (name+'.json')).read_text('utf8'))
places,geo,media,cities,maps=map(load,['catalog','geo','credits','cities','maps'])
counts = collections.Counter()
local = collections.Counter()
tracked=set()
for p in places:
    city=p['city']
    assert city in cities and p['id'] not in tracked
    tracked.add(p['id'])
    assert p['refs'] and all(urlparse(s['url']).scheme in ['https','http'] for s in p['refs'])
    assert not p.get('surrounding') or not p.get('scores')
    assert p['stay'] > 0 and 0 <= p['window'][0] < p['window'][1] <= 1440
    assert not p.get('photo') or p['photo'] in media
    x,y=geo[p['id']]
    assert 73 < x < 136 and 18 < y < 55
    counts[city]+=1
    local[city] += 'local' in p['tags']
assert tracked == geo.keys()
for city in ['北京','成都','上海']:
    assert counts[city]>=30 and local[city]>=10
    print(city,counts[city],local[city])
public=root/'web'/'public'/'assets'
for k,v in media.items():
    assert re.fullmatch('[a-z0-9_-]+',k) and (public/'photo'/(k+'.webp')).is_file()
    assert v['artist'] and v['terms'].startswith('https://creativecommons.org/') and v['license'].startswith('CC')
for v in maps.values():assert (public/v['src']).is_file()
print(len(cities),'destinations indexed,',len(tracked),'place records,',len(media),'photo credits,',len(maps),'local maps')
