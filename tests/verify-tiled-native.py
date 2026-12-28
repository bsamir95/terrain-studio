"""Independent native raster reconstruction from actual source and extracted Tiled files.
Usage: python tests/verify-tiled-native.py /path/to/TILED_TEST_ARTIFACTS
Requires Pillow. Does not run Tiled runtime.
"""
import base64
import io
import json
import sys
import zipfile
from pathlib import Path
from PIL import Image, ImageChops

folder = Path(sys.argv[1])
oracle = json.loads((folder / 'oracle.json').read_text())
src = Path(__file__).resolve().parent.parent / 'painter'
with zipfile.ZipFile(folder / 'map.zip') as archive:
    assert archive.testzip() is None
    tmj = json.loads(archive.read('map.tmj'))
    sets = []
    for ref in tmj['tilesets']:
        tsj = json.loads(archive.read(ref['source']))
        im = Image.open(io.BytesIO(archive.read(str(Path(ref['source']).parent / tsj['image'])))).convert('RGBA')
        assert im.size == (tsj['imagewidth'],tsj['imageheight'])
        sets.append((ref['firstgid'],tsj,im))
    def crop(img, tile, columns, size):
        x,y = tile % columns * size, tile // columns * size
        return img.crop((x,y,x+size,y+size))
    def gid_tile(gid):
        first,tsj,im=next(s for s in reversed(sets) if s[0]<=gid)
        assert 0 <= gid-first < tsj['tilecount']
        return crop(im,gid-first,tsj['columns'],tsj['tilewidth'])
    # Independently interpret Tiled document (not core's resolver).
    actual=Image.new('RGBA',(tmj['width']*tmj['tilewidth'],tmj['height']*tmj['tileheight']))
    for n,gid in enumerate(tmj['layers'][0]['data']):
        actual.paste(gid_tile(gid),(n%tmj['width']*32,n//tmj['width']*32))
    assert tmj['layers'][1]['draworder']=='index'
    for obj in tmj['layers'][1]['objects']:
        actual.alpha_composite(gid_tile(obj['gid']),(int(obj['x']),int(obj['y']-obj['height'])))
    # Source independently decoded using original manifest native tile names and original stamp order.
    manifest={a['id']:a for a in oracle['manifest']['atlases']+oracle['manifest']['triads']}
    source={name:Image.open(src/a['image']).convert('RGBA') for name,a in manifest.items()}
    expected=Image.new('RGBA',(oracle['width']*32,oracle['height']*32))
    for n,q in enumerate(oracle['cells']):
        target=(n%oracle['width']*32,n//oracle['width']*32)
        expected.paste(crop(source[q['atlas']],q['tile'],manifest[q['atlas']]['columns'],32),target)
    imports={i['id']:(i,Image.open(io.BytesIO(base64.b64decode(i['url'].split(',')[1]))).convert('RGBA')) for i in oracle['imports']}
    for stamp in oracle['stamps']:
        imp,im=imports[stamp['sheet']]
        expected.alpha_composite(crop(im,stamp['tile'],imp['width']//imp['size'],imp['size']),(stamp['x'],stamp['y']))
    # Compare all RGBA channels; alpha-only getbbox would hide RGB disagreements.
    difference=ImageChops.difference(actual,expected)
    assert all(channel.getbbox() is None for channel in difference.split())
    report={'pixels':actual.width*actual.height,'rgbaMismatch':0,'size':list(actual.size),'tilesets':len(sets),'objects':len(tmj['layers'][1]['objects']),'zipCrc':'pass','tiledRuntime':'not tested'}
    (folder/'raster-proof.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report))
