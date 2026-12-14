"""Rebuild tiled PBR maps from five unpacked ambientCG CC0 1K-JPG sets.
Usage: python3 tools/pack-pbr.py /path/to/unpacked (one folder per asset ID).
Maps are packed for local file:// use and do not contain listing photographs.
"""
import base64,io,json,sys
from pathlib import Path
import numpy as np
from PIL import Image

root=Path(sys.argv[1])
dest=Path(__file__).resolve().parents[1]/'viewer'/'pbr-maps.js'
textures={}
for key,asset,size,gain in [('boards','WoodFloor007',1024,.58),('veneer','Wood001',1024,1.26),
                           ('wall','Plaster002',512,.25),('stone','Concrete030',512,1.06),
                           ('steel','Metal010',512,.28)]:
    def read(channel):
        im=Image.open(root/asset/(asset+'_1K-JPG_'+channel+'.jpg')).convert('RGB')
        data=np.asarray(im.resize((size,size),Image.Resampling.LANCZOS),dtype=float)
        if key=='boards':
            data=np.rot90(data).copy()
            if channel=='NormalGL':
                data[:,:,:2]=np.stack((255-data[:,:,1],data[:,:,0]),axis=-1)
        return data
    def encode(a,quality):
        out=io.BytesIO()
        Image.fromarray(a.clip(0,255).round().astype('uint8')).save(out,format='WEBP',quality=quality,method=5)
        return 'data:image/webp;base64,'+base64.b64encode(out.getvalue()).decode()
    # Preserve measured spatial variation around a new reference finish.
    c=read('Color')
    c=216+(c-c.mean((0,1)))*gain
    n=(read('NormalGL')/127.5-1)
    n/=np.maximum(.01,np.linalg.norm(n,axis=2,keepdims=True))
    r=read('Roughness')[:,:,1]
    r=192+(r-r.mean())*.92
    textures[key]=dict(source=asset,color=encode(c,89),normal=encode((n+1)*127.5,94),rough=encode(r,88))
dest.write_text('// ambientCG CC0, see MATERIALS.md\nconst surfaceMaps='+json.dumps(textures,separators=(',',':'))+';\n')
print(dest.stat().st_size)
