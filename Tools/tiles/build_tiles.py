#!/usr/bin/env python3
"""Cut OSM + Overture + Copernicus DEM data into streamable 0.01-degree tiles.

Tile (ix, iy) covers lon [ix/100, ix/100+0.01) and lat [iy/100, iy/100+0.01) -- roughly 0.93 x 1.11 km in Syria.
All coordinates stay in real WGS84: geometry is stored as integer offsets in 1e-6 degrees (~0.1 m) from the tile's
south-west corner, so nothing is projected or rescaled here and the client converts with the same function it
already uses for the Umayyad Square data.

Tile JSON:
  {"ix","iy","lon0","lat0","u":1e-6,
   "dem": {"n":33,"min":..,"h":[...metres above sea level, row-major from SW, rows = south->north]},
   "roads":[{"k":highway,"w":width_m,"o":oneway,"b":bridge,"t":tunnel,"l":layer,"n":name,"p":[dlon,dlat,...]}],
   "buildings":[{"p":[dlon,dlat,...],"h":height,"lv":levels,"n":name,"s":"overture|osm"}],
   "water":[{"k":kind,"p":[...]}], "land":[{"k":landuse,"p":[...]}]}
"""
import argparse, gzip, json, math, os, sys
from shapely.geometry import shape, box, LineString, Polygon, MultiPolygon, MultiLineString, GeometryCollection
from shapely.ops import unary_union

STEP = 0.01
UNIT = 1e-6
DEM_N = 33

ROAD_WIDTH = {'motorway': 14, 'motorway_link': 7, 'trunk': 12, 'trunk_link': 7, 'primary': 11, 'primary_link': 6, 'secondary': 9,
              'secondary_link': 6, 'tertiary': 7.5, 'tertiary_link': 5, 'residential': 6, 'unclassified': 6, 'living_street': 5,
              'service': 4, 'pedestrian': 4, 'footway': 2, 'path': 1.5, 'cycleway': 2.5, 'steps': 2, 'track': 3.5}
LAND_KEYS = {'landuse': {'grass', 'forest', 'meadow', 'recreation_ground', 'cemetery', 'farmland', 'orchard', 'residential', 'commercial', 'industrial', 'retail', 'military', 'village_green'},
             'leisure': {'park', 'garden', 'pitch', 'playground', 'sports_centre', 'stadium'},
             'natural': {'wood', 'scrub', 'grassland', 'sand', 'bare_rock', 'heath', 'scree'}}


def width_of(t):
    w = None
    try:
        w = float(str(t.get('width', '')).replace('m', '').strip())
    except ValueError:
        pass
    if w and 1 <= w <= 40:
        return w
    base = ROAD_WIDTH.get(t.get('highway'), 4)
    try:
        lanes = int(t.get('lanes', 0))
        if 1 <= lanes <= 8 and t.get('highway') not in ('footway', 'path', 'steps', 'pedestrian'):
            base = max(base, lanes * 3.15)
    except ValueError:
        pass
    return base


def to_ints(coords, lon0, lat0):
    out = []
    for c in coords:
        out.append(round((c[0] - lon0) / UNIT))
        out.append(round((c[1] - lat0) / UNIT))
    return out


def parts(geom, kinds):
    if geom.is_empty:
        return []
    if geom.geom_type in kinds:
        return [geom]
    if hasattr(geom, 'geoms'):
        out = []
        for g in geom.geoms:
            out += parts(g, kinds)
        return out
    return []


def ring_coords(poly):
    return list(poly.exterior.coords)[:-1]


class Tiles:
    def __init__(self):
        self.t = {}

    def get(self, ix, iy):
        k = (ix, iy)
        if k not in self.t:
            self.t[k] = {'ix': ix, 'iy': iy, 'lon0': ix * STEP, 'lat0': iy * STEP, 'u': UNIT, 'roads': [], 'buildings': [], 'water': [], 'land': []}
        return self.t[k]


def tile_range(bounds):
    minx, miny, maxx, maxy = bounds
    return range(math.floor(minx / STEP + 1e-9), math.floor(maxx / STEP - 1e-9) + 1), range(math.floor(miny / STEP + 1e-9), math.floor(maxy / STEP - 1e-9) + 1)


def add_clipped(tiles, key, geom, kinds, make):
    xs, ys = tile_range(geom.bounds)
    for ix in xs:
        for iy in ys:
            cell = box(ix * STEP, iy * STEP, (ix + 1) * STEP, (iy + 1) * STEP)
            piece = geom.intersection(cell)
            for p in parts(piece, kinds):
                tile = tiles.get(ix, iy)
                item = make(p, tile['lon0'], tile['lat0'])
                if item:
                    tile[key].append(item)


def load_features(path):
    with open(path, encoding='utf-8') as f:
        head = f.read(1)
        f.seek(0)
        if head == '{':
            try:
                yield from json.load(f).get('features', [])
                return
            except json.JSONDecodeError:
                f.seek(0)
        for line in f:
            line = line.strip().lstrip('\x1e')
            if line:
                yield json.loads(line)


def build(args):
    west, south, east, north = args.bbox
    bounds = box(west, south, east, north)
    tiles = Tiles()
    n_road = n_bld = n_water = n_land = 0

    for f in load_features(args.osm):
        t = f.get('properties') or {}
        try:
            g = shape(f['geometry'])
        except Exception:
            continue
        if not g.intersects(bounds):
            continue
        if t.get('highway') and t['highway'] in ROAD_WIDTH and g.geom_type in ('LineString', 'MultiLineString'):
            w = width_of(t)
            def make_road(p, lon0, lat0, t=t, w=w):
                if len(p.coords) < 2:
                    return None
                r = {'k': t['highway'], 'w': round(w, 1), 'p': to_ints(p.coords, lon0, lat0)}
                if t.get('oneway') in ('yes', '1', '-1'): r['o'] = t['oneway']
                if t.get('junction') == 'roundabout': r['j'] = 1
                if t.get('bridge') in ('yes', 'viaduct'): r['b'] = 1
                if t.get('tunnel') in ('yes', 'building_passage'): r['t'] = 1
                if t.get('layer'): r['l'] = t['layer']
                if t.get('name'): r['n'] = t['name']
                return r
            add_clipped(tiles, 'roads', g, ('LineString',), make_road)
            n_road += 1
        elif t.get('building') and g.geom_type in ('Polygon', 'MultiPolygon') and (t.get('name') or t.get('height') or t.get('building:levels') or t['building'] != 'yes') and not args.overture:
            add_building(tiles, g, t, 'osm'); n_bld += 1
        elif t.get('building') and g.geom_type in ('Polygon', 'MultiPolygon') and (t.get('name') or t.get('height') or t.get('building:levels')):
            add_building(tiles, g, t, 'osm'); n_bld += 1
        elif (t.get('natural') == 'water' or t.get('waterway') in ('river', 'stream', 'canal', 'drain', 'riverbank') or t.get('water')) and g.geom_type in ('Polygon', 'MultiPolygon', 'LineString', 'MultiLineString'):
            kind = 'area' if g.geom_type in ('Polygon', 'MultiPolygon') else (t.get('waterway') or 'river')
            kinds = ('Polygon',) if kind == 'area' else ('LineString',)
            def make_w(p, lon0, lat0, kind=kind, t=t):
                c = ring_coords(p) if p.geom_type == 'Polygon' else list(p.coords)
                if len(c) < 2: return None
                r = {'k': kind, 'p': to_ints(c, lon0, lat0)}
                if kind != 'area' and t.get('width'):
                    try: r['w'] = float(str(t['width']).replace('m', ''))
                    except ValueError: pass
                return r
            add_clipped(tiles, 'water', g, kinds, make_w); n_water += 1
        else:
            for key, vals in LAND_KEYS.items():
                if t.get(key) in vals and g.geom_type in ('Polygon', 'MultiPolygon'):
                    def make_l(p, lon0, lat0, kind=t[key]):
                        c = ring_coords(p)
                        return {'k': kind, 'p': to_ints(c, lon0, lat0)} if len(c) > 2 else None
                    add_clipped(tiles, 'land', g, ('Polygon',), make_l); n_land += 1
                    break

    if args.overture:
        for f in load_features(args.overture):
            t = f.get('properties') or {}
            try:
                g = shape(f['geometry'])
            except Exception:
                continue
            if g.geom_type not in ('Polygon', 'MultiPolygon') or not g.intersects(bounds):
                continue
            add_building(tiles, g, t, 'overture'); n_bld += 1

    if args.dem:
        add_dem(tiles, args, bounds)
    else:
        # flat sea-level terrain keeps the tile format uniform when no DEM is available
        for (ix, iy), tile in tiles.t.items():
            tile['dem'] = {'n': DEM_N, 'min': 0, 'h': [0] * (DEM_N * DEM_N)}

    os.makedirs(args.out, exist_ok=True)
    index = []
    for (ix, iy), tile in sorted(tiles.t.items()):
        name = f'{ix}_{iy}.json'
        data = json.dumps(tile, separators=(',', ':'), ensure_ascii=False)
        with open(os.path.join(args.out, name), 'w', encoding='utf-8') as fh:
            fh.write(data)
        index.append({'ix': ix, 'iy': iy, 'r': len(tile['roads']), 'b': len(tile['buildings']), 'bytes': len(data)})
    with open(os.path.join(args.out, 'index.json'), 'w') as fh:
        json.dump({'step': STEP, 'unit': UNIT, 'dem_n': DEM_N, 'bbox': args.bbox, 'tiles': index}, fh, separators=(',', ':'))
    print(f'{len(index)} tiles, {n_road} roads, {n_bld} buildings, {n_water} water, {n_land} land features')


def add_building(tiles, g, t, source):
    for p in parts(g, ('Polygon',)):
        c = p.centroid
        ix, iy = math.floor(c.x / STEP), math.floor(c.y / STEP)
        tile = tiles.get(ix, iy)
        ring = ring_coords(p)
        if len(ring) < 3:
            continue
        b = {'p': to_ints(ring, tile['lon0'], tile['lat0']), 's': source[0]}
        h = t.get('height')
        try:
            if h is not None and float(str(h).replace('m', '')) > 0: b['h'] = round(float(str(h).replace('m', '')), 1)
        except ValueError:
            pass
        lv = t.get('building:levels') or t.get('num_floors')
        try:
            if lv is not None and int(float(lv)) > 0: b['lv'] = int(float(lv))
        except ValueError:
            pass
        if t.get('name'): b['n'] = t['name']
        tile['buildings'].append(b)


def add_dem(tiles, args, bounds):
    import numpy as np, rasterio
    from rasterio.merge import merge
    west, south, east, north = args.bbox
    srcs = []
    for lat in range(math.floor(south), math.floor(north) + 1):
        for lon in range(math.floor(west), math.floor(east) + 1):
            tag = f'N{lat:02d}_00_E{lon:03d}_00'
            key = f'Copernicus_DEM_COG_10_{tag}_DEM/Copernicus_DEM_COG_10_{tag}_DEM.tif'
            candidates = [f'/vsis3/copernicus-dem-30m/{key}',
                          f'https://copernicus-dem-30m.s3.eu-central-1.amazonaws.com/{key}',
                          f'https://copernicus-dem-30m.s3.amazonaws.com/{key}']
            for url in candidates:
                try:
                    with rasterio.Env(AWS_NO_SIGN_REQUEST='YES', AWS_REGION='eu-central-1', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'):
                        srcs.append(rasterio.open(url))
                    print('DEM tile', tag, 'from', url.split('/')[2] if url.startswith('http') else 'vsis3')
                    break
                except Exception as e:
                    print('DEM candidate failed:', url, str(e)[:120], file=sys.stderr)
            else:
                raise SystemExit(f'No Copernicus DEM source reachable for {tag}')
    with rasterio.Env(AWS_NO_SIGN_REQUEST='YES', AWS_REGION='eu-central-1'):
        arr, tr = merge(srcs, bounds=(west - 0.01, south - 0.01, east + 0.01, north + 0.01), nodata=-32768)
    dem = arr[0].astype('float64')
    dem[dem <= -9999] = np.nan
    inv = ~tr
    def sample(lon, lat):
        x, y = inv * (lon, lat)
        x -= 0.5; y -= 0.5
        x0, y0 = int(math.floor(x)), int(math.floor(y))
        x0 = min(max(x0, 0), dem.shape[1] - 2); y0 = min(max(y0, 0), dem.shape[0] - 2)
        fx, fy = min(max(x - x0, 0), 1), min(max(y - y0, 0), 1)
        v = (dem[y0, x0] * (1 - fx) * (1 - fy) + dem[y0, x0 + 1] * fx * (1 - fy) + dem[y0 + 1, x0] * (1 - fx) * fy + dem[y0 + 1, x0 + 1] * fx * fy)
        return 0.0 if math.isnan(v) else float(v)
    # DEM for every tile that touches the bbox, including empty ones, so terrain is continuous
    xs, ys = tile_range(bounds.bounds)
    for ix in xs:
        for iy in ys:
            tile = tiles.get(ix, iy)
            hs = [round(sample(tile['lon0'] + STEP * i / (DEM_N - 1), tile['lat0'] + STEP * j / (DEM_N - 1)), 1) for j in range(DEM_N) for i in range(DEM_N)]
            tile['dem'] = {'n': DEM_N, 'min': min(hs), 'h': hs}


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--bbox', nargs=4, type=float, metavar=('W', 'S', 'E', 'N'), required=True)
    ap.add_argument('--osm', required=True, help='GeoJSON or GeoJSON-seq of OSM features')
    ap.add_argument('--overture', help='Overture buildings GeoJSON')
    ap.add_argument('--dem', action='store_true', help='sample Copernicus GLO-30 (needs internet)')
    ap.add_argument('--out', required=True)
    build(ap.parse_args())
