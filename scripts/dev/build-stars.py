# One-off: turns the Yale Bright Star Catalogue (5th edition) into data/stars.json.
# Source: https://raw.githubusercontent.com/brettonw/YaleBrightStarCatalog/master/bsc5-short.json
# (a JSON copy of the catalogue published at http://tdc-www.harvard.edu/catalogs/bsc5.html).
# Each star is stored as four whole numbers: right ascension and declination in hundredths of a
# degree (J2000), brightness in hundredths of a magnitude, and surface temperature in hundreds of K.
# Usage: python3 build-stars.py bsc5-short.json data/stars.json
import json, re, sys
src, out = sys.argv[1], sys.argv[2]
stars = []
for s in json.load(open(src, encoding='utf-8')):
    try:
        h, m, sec = re.match(r'(\d+)h (\d+)m ([\d.]+)s', s['RA']).groups()
        sign, d, mi, se = re.match(r'([+-])(\d+)° (\d+)′ (\d+)″', s['Dec']).groups()
        mag = float(s['V'])
    except (KeyError, AttributeError, ValueError):
        continue  # a few catalogue entries are not stars (novae, clusters) and have no position
    ra = (int(h) + int(m) / 60 + float(sec) / 3600) * 15
    dec = (int(d) + int(mi) / 60 + int(se) / 3600) * (-1 if sign == '-' else 1)
    temp = int(s['K']) if s.get('K') else 0
    stars.append((mag, [round(ra * 100), round(dec * 100), round(mag * 100), round(temp / 100)]))
stars.sort(key=lambda x: x[0])
flat = [v for _, row in stars for v in row]
json.dump({
    'source': 'Yale Bright Star Catalogue, 5th revised edition (Hoffleit and Warren, 1991)',
    'source_url': 'http://tdc-www.harvard.edu/catalogs/bsc5.html',
    'fields': ['right ascension (degrees x 100, J2000)', 'declination (degrees x 100)', 'visual magnitude x 100', 'temperature (K / 100, 0 = not listed)'],
    'count': len(stars),
    'stars': flat,
}, open(out, 'w'), separators=(',', ':'))
print(len(stars), 'stars; brightest', stars[0], 'faintest', stars[-1])
