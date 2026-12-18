# Umayyad Mosque — Landmark 001

This page is the first 1:1 site reconstruction workbench for Project Syria.

## Current source data

- OSM area relation: `a630511954`
- OSM outer way: `w315255977`
- Projection: UTM zone 37N (EPSG:32637), shifted to a local origin; all scene coordinates are metres.
- Site context: 650 m × 550 m around the mosque.
- Current extract: 759 mapped building features and 95 mapped roads/paths.
- Three principal minaret point locations are used as geographic anchors.

OpenStreetMap data is available under the Open Database License (ODbL) 1.0. Attribution: © OpenStreetMap contributors.

## Accuracy status

The mosque's outer footprint is real mapped geometry. The courtyard and prayer-hall dimensions are based on published architectural references. The current 3D interior is only a structural blockout: column spacing, exact facade geometry, roof profiles, surface materials, and minaret elevations are not yet a verified survey model.

Do not describe this page as a finished or photogrammetrically accurate reconstruction.

## Next production gates

1. Verify the OSM footprint orientation and courtyard / prayer hall placement against an architectural plan.
2. Build measured wall, gate, portico and arcade geometry.
3. Reconstruct the prayer-hall facade, transept, dome and three minarets from documented references.
4. Add roof, stone, marble, mosaic and metal materials from current-condition references.
5. Validate at ground level and on mobile before expanding to surrounding Old City blocks.

## Minaret and treasury anchors

The three modelled minaret anchors are selected by OSM node ID, not by the English name tag alone:

- `n12420762431` — The White Lighthouse, used as the northern Minaret of the Bride anchor.
- `n12420762432` — Minaret of Qaitbay, southwest.
- `n12420762433` — Minaret of Jesus, southeast; OSM records a 77 m height.

The fourth point, `n12420762435`, carries a misleading English name tag of “Minaret of the Bride” but its Arabic name and Wikidata identity identify Qubbat al-Khazna (the Treasury Dome). It is therefore rendered as the courtyard treasury pavilion, not as a fourth minaret. The three tower silhouettes are architectural blockouts; only the Jesus Minaret's 77 m height is currently source-tagged. The Bride and Qaitbay heights are provisional visual estimates.

## Mapped entrances

The four wall openings and stone arch blockouts are placed from the mapped entrance nodes:

- North: Bab al-Kallaseh — `n3213611699`
- East: Bab Jiroun / al-Nawfara — `n3213611700`
- South: Bab al-Ziyada — `n3213620936`
- West: Bab al-Barid / al-Miskiyya — `n3213620937`

Opening widths and arch profiles are provisional blockout dimensions, not measured gate surveys.
