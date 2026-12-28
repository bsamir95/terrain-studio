"""Independent native raster audit; optional test-only Pillow + numpy."""
from pathlib import Path
import json
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]/'painter'/'assets'
OUT=ROOT/'water-motion'
manifest=json.loads((OUT/'manifest.json').read_text())
def raster(path):
    return np.asarray(Image.open(path).convert('RGBA'))
def tiles(im):
    return im.reshape(-1,32,16,32,4).transpose(0,2,1,3,4).reshape(-1,32,32,4)
totals={'atlases':0,'phaseTiles':0,'animatedTracks':0,'edgeComparisons':0,'outsideWaterChanged':0}
for a in manifest['atlases']:
    base=tiles(raster(ROOT/(a['atlas']+'.png')))
    full=tiles(raster(OUT/Path(a['image']).name))
    assert base.shape==(128,32,32,4) and full.shape==(1152,32,32,4)
    assert np.array_equal(full[:128],base)
    frames=full[128:].reshape(8,128,32,32,4)
    permitted=((base==[62,89,97,255]).all(-1)|(base==[95,127,128,255]).all(-1))
    diff=np.any(frames!=base[None],axis=-1)
    assert not diff[:,:,:2,:].any() and not diff[:,:,-2:,:].any()
    assert not diff[:,:,:,:2].any() and not diff[:,:,:,-2:].any()
    assert not (diff&~permitted[None]).any()
    assert np.array_equal(frames[:,:,:,:,3],np.broadcast_to(base[:,:,:,3],(8,128,32,32)))
    tracked=set(map(int,a['tracks']))
    assert {i for i in range(128) if diff[:,i].any()}==tracked
    assert diff.sum((2,3)).max()<=10
    loop=np.any(frames!=np.roll(frames,1,axis=0),axis=-1)
    assert loop.sum((2,3)).max()<=16
    totals['atlases']+=1
    totals['phaseTiles']+=8*128
    totals['animatedTracks']+=len(tracked)
    totals['edgeComparisons']+=8*128*4
print(json.dumps(totals,indent=2))
