# One-off: turns NASA's source images into the textures the globe uses.
# Sources (public domain, NASA Earth Observatory / Visible Earth):
#   Blue Marble Next Generation with topography and bathymetry, one image per month (2004):
#     https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/<month>/world.topo.bathy.2004MM.3x5400x2700.jpg
#   Black Marble 2016 (Earth at night):
#     https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg
# Usage: python3 build-earth-textures.py <folder with bmng-01.jpg .. bmng-12.jpg and blackmarble.jpg> <output folder>
import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src, out = sys.argv[1], sys.argv[2]
for m in range(1, 13):
    im = Image.open(f'{src}/bmng-{m:02d}.jpg').convert('RGB')
    im.resize((4096, 2048), Image.LANCZOS).save(f'{out}/day-{m:02d}-4k.jpg', quality=74, optimize=True, progressive=True)
    im.resize((2048, 1024), Image.LANCZOS).save(f'{out}/day-{m:02d}-2k.jpg', quality=76, optimize=True, progressive=True)
night = Image.open(f'{src}/blackmarble.jpg').convert('RGB')
# City lights are tiny bright points on black, which ordinary JPEG settings turn into visible squares,
# so the night pictures are saved at higher quality and without color subsampling.
night.resize((4096, 2048), Image.LANCZOS).save(f'{out}/night-4k.jpg', quality=90, subsampling=0, optimize=True, progressive=True)
night.resize((2048, 1024), Image.LANCZOS).save(f'{out}/night-2k.jpg', quality=90, subsampling=0, optimize=True, progressive=True)
