# Umayyad Mosque — Landmark 001

This page is the first 1:1 site reconstruction workbench for Project Syria. It is an architectural blockout built over real georeferenced OSM context, not a finished survey or photogrammetric model.

## Current source data

- OSM area relation: `a630511954`
- OSM outer way: `w315255977`
- Projection: UTM zone 37N (EPSG:32637), shifted to a local origin; all scene coordinates are metres.
- Site context: 650 m × 550 m around the mosque.
- Current extract: 759 mapped building features and 95 mapped roads/paths.
- Three principal minaret point locations are used as geographic anchors.

OpenStreetMap data is available under the Open Database License (ODbL) 1.0. Attribution: © OpenStreetMap contributors.

## Accuracy status

The mosque's outer footprint, surrounding context, minaret points, gates and Treasury anchor are real mapped geometry. Courtyard and prayer-hall dimensions follow published architectural references. The 3D page now contains the enclosure, gate openings, a two-level three-sided riwaq, three-aisle prayer hall, two-tier column arcades, pitched aisle roofs, raised transept and dome, mihrab, Saint John shrine marker, Barada-mosaic study panels, Treasury, Clock and ablution pavilions, and three distinct minaret blockouts. Exact facade profiles, column schedules, roof details and most elevations still require measured references.

Do not describe this page as a finished or photogrammetrically accurate reconstruction.

## Next production gates

1. Compare the full top-down blockout against a reliable mosque plan, especially the Clock pavilion and ablution feature positions.
2. Replace schematic arch, pier, roof and minaret dimensions with measured elevations and photographs.
3. Verify the courtyard paving, surviving Barada mosaic, prayer-hall facade and treasury decoration against current-condition references.
4. Run a real ground-level walkthrough and mobile performance check; the current automated deployment checks JavaScript syntax but does not prove visual correctness on a phone.
5. Only after the mosque passes those checks, expand the reconstruction into adjacent Old City blocks.

## Minaret and treasury anchors

The three modelled minaret anchors are selected by OSM node ID, not by the English name tag alone:

- `n12420762431` — The White Lighthouse, used as the northern Minaret of the Bride anchor.
- `n12420762432` — Minaret of Qaitbay, southwest.
- `n12420762433` — Minaret of Jesus, southeast; OSM records a 77 m height.

The fourth point, `n12420762435`, is the mapped **Qubbat al-Khazna / Treasury** anchor. Its English `name:en` tag says “Minaret of the Bride”, but its Arabic `name` is “Qubbat al-Khazna” and its Wikidata ID `Q7269646` identifies the Treasury Dome. Mapcarta also resolves this exact OSM node as Qubbat al-Khazna. It is therefore used for the Treasury pavilion and excluded from the three-minaret set. The current Treasury shape is an octagonal eight-column blockout; the node anchors its location, while its measured dimensions and decoration still need verification.

The three tower models use the separate mapped minaret nodes. Only the Jesus Minaret's 77 m height is source-tagged in this dataset. The Bride and Qaitbay heights remain provisional visual estimates.

## Mapped entrances

The four wall openings and stone arch blockouts are placed from the mapped entrance nodes:

- North: Bab al-Kallaseh — `n3213611699`
- East: Bab Jiroun / al-Nawfara — `n3213611700`
- South: Bab al-Ziyada — `n3213620936`
- West: Bab al-Barid / al-Miskiyya — `n3213620937`

Opening widths and arch profiles are provisional blockout dimensions, not measured gate surveys.


## Courtyard structures and references

- Treasury / Qubbat al-Khazna: location anchored to OSM node `n12420762435`; the current octagonal eight-column shape is a measured-form blockout, not a detailed survey.
- Dome of the Clock: placed east of the courtyard using the published plan relationship; exact coordinate and elevation are not sourced by this OSM extract.
- Ablution pavilion / fountain: placed near the courtyard centre according to the plan; its current canopy, basin and dome are schematic.
- Courtyard dimensions: 122.5 m × 50 m. Prayer hall: 136 m × 37 m. Qantara gives the central nave cornice height as 25.67 m.
- OSM source: Geofabrik Syria PBF, clipped to a 650 m × 550 m local context; ODbL 1.0, © OpenStreetMap contributors.
- Architectural references: [Discover Islamic Art / MWNF](https://islamicart.museumwnf.org/database_item.php?id=monuments%3BISL%3Bsy%3BMon01%3B11%3Ben), [Qantara](https://www.qantara-med.org/public/show_document.php?do_id=1371&lang=en), [OSM node resolution for Qubbat al-Khazna](https://mapcarta.com/N12420762435).
