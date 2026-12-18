# Umayyad Mosque — First Landmark Production Target

Status: source dataset prepared; browser architectural blockout v0.4 deployed  
Location: Old City, Damascus, Syria  
Anchor: 33.51139° N, 36.30667° E  
OpenStreetMap monument way: 315255977

## Non-negotiable target

Build the Umayyad Mosque as a measured, geographically anchored 1:1 landmark. Do not substitute a generic mosque, a procedural box, or an approximate silhouette and call it complete.

One Unreal unit represents one centimetre; 100 Unreal units represent one metre. All site geometry must be georeferenced in the Damascus local projected CRS (EPSG:32637), with the world origin documented and stable.

## Verified reference dimensions

The following published dimensions are the starting control measurements, not permission to distort the source geometry to fit them:

- Outer enclosure: approximately 158 m × 100 m.
- Courtyard: approximately 122.5 m × 50 m.
- Prayer hall: approximately 136 m × 37 m.
- Courtyard porticoes on three sides.
- Prayer hall with three longitudinal aisles, two rows of reused columns, and a taller central transept/nave.
- Three minarets: Minaret of the Bride (north), Jesus Minaret (southeast), and the southwest minaret.
- Courtyard includes the domed treasury structure.

Sources:
- Discover Islamic Art / Museum With No Frontiers: https://islamicart.museumwnf.org/database_item.php?id=monument%3BISL%3Bsy%3BMon01%3B11%3Ben&pageT=N
- ALECSO monument observatory: https://n.alecso.org/en/observatory/monument/94-%D8%A7%D9%84%D8%AC%D8%A7%D9%85%D8%B9-%D8%A7%D9%84%D8%A3%D9%85%D9%88%D9%8A-%D8%A8%D8%AF%D9%85%D8%B4%D9%82/index.html
- Qantara: https://www.qantara-med.org/public/show_document.php?do_id=1371&lang=en

## Geometry layers

1. Survey footprint and enclosure walls, including gates, wall offsets, pilasters and corner conditions.
2. Courtyard paving, level changes, drainage details and ablution/fountain features.
3. Three-sided courtyard riwaq: individual piers/columns, capitals, arches, upper arcade, parapets and roof.
4. Prayer hall: outer walls, entrances, three aisles, column rows, arcade levels, central nave/transept, dome and roof volumes.
5. Three minarets as distinct measured structures. Do not use one generic tower mesh.
6. Courtyard treasury and other fixed courtyard structures.
7. Surface materials: stone, marble, plaster, mosaic and metal details, based on documented current-condition references.
8. Surrounding Old City context: actual streets, parcels, adjacent buildings and entrances from OSM.


## Current implementation status

The browser workbench at `web-demo/umayyad-mosque/` now renders a structural site blockout over the packaged, locally projected OSM context.

Implemented as separate geometry groups/features:
- Real outer enclosure footprint with four mapped entrance anchors and wall openings.
- Courtyard plan at 122.5 m × 50 m with marble paving study.
- Three-sided, two-level courtyard riwaq with rectangular north piers and round east/west supports.
- Prayer hall plan at 136 m × 37 m, three east-west aisles, two arcade rows, upper arcade tier, pitched roof ranges, raised transept and dome.
- Central qibla mihrab blockout and Saint John the Baptist shrine marker.
- Three distinct minaret blockouts positioned from their mapped OSM anchors.
- Qubbat al-Khazna / Treasury pavilion positioned from mapped OSM node `n12420762435`.
- Clock and ablution pavilions, placed using the published plan relationship; exact coordinates are not available in the current extract.
- Limestone, marble, roof-stone and mosaic-study textures.

### Important OSM identity correction

OSM node `n12420762435` is tagged with the English name “Minaret of the Bride” and `tower:type=minaret`, but its Arabic name is “Qubbat al-Khazna” and its Wikidata identifier is `Q7269646`. The point resolves to the Treasury Dome, so it is used as the Treasury location anchor and is excluded from the three-minaret model set. The actual northern minaret uses node `n12420762431` (“The White Lighthouse”).

### Accuracy boundary

The OSM source anchors the perimeter, streets, gates, nearby buildings, the three minaret locations and the Treasury location. The published plan controls the courtyard and prayer-hall dimensions. The clock pavilion and ablution feature are plan-position estimates. Most tower heights, column spacing, roof profiles, surface details and interior elevations remain schematic until verified against measured plans, elevations or a licensed survey. The page is an architectural blockout, not a finished or photogrammetric reconstruction.

The current GitHub Pages workflow validates module syntax and deploys the page. It does not perform a full visual comparison or validate the 3D scene on a physical phone.

## Evidence and accuracy rules

- Preserve original OSM element IDs and source tags in the source dataset.
- OSM footprints locate features; they do not prove facade appearance, exact heights or interior details.
- Use measured published dimensions as checks, not as invented coordinates.
- Keep unknown dimensions explicitly marked as estimated until supported by reliable references.
- Use multiple orthographic and ground-level references before authoring detailed facades.
- Do not use generated imagery as evidence of real architecture.
- Do not claim photogrammetric or survey accuracy without an actual licensed survey/point-cloud source.
- Record data source, retrieval date, license and provenance in every exported dataset.

## Acceptance gates

A milestone is not complete until:
- The real OSM footprint and surrounding street geometry are loaded.
- The footprint is correctly oriented and dimensionally checked in metres.
- The courtyard, prayer hall and porticoes are separate geometry groups.
- The three minarets occupy their correct respective locations and have distinct silhouettes.
- A top-down comparison against a reliable plan shows the correct spatial arrangement.
- A ground-level walkthrough has no placeholder blocks or missing major structures.
- The landmark works at the intended mobile chunk scale without visible cracks at tile boundaries.

## Initial data window

Use WGS84 bounds 36.3030, 33.5090, 36.3110, 33.5145 (west, south, east, north) for the initial landmark-plus-context extract. Keep the larger Old City expansion as a separate later tile set.
