# Virtual tour & video (feature "tour")

Routes: `tour` (`/tour/:projectId`, opened via `openTour(projectId)` from `tour/api.ts`) and `savedVideos` (`/videos`).

## How it works
- **Model**: the project's `HouseModel` is rendered with `studio/api.buildHouseObject3D(house, { quality, showRoof, showFurniture, showSite })` plus a ground plane. Projects without walls/rooms show an empty state that links to the 2D plan editor.
- **Walking** (`lib/collision.ts`, `three/engine.ts`): left virtual joystick moves (1.5 m/s), dragging anywhere else on the view looks around. The walker is a 0.25 m circle at eye height 1.6 m above the floor elevation, collided against wall centerline segments (radius + half thickness) with sliding and sub-stepping (no tunnelling). Door openings (`kind: 'door'`, sill < 0.3 m) are cut out of the walls so you can pass; windows stay solid.
- **Stairs** (`lib/navigation.ts stairMoveAt`): standing on a stair footprint (± 0.4 m) shows "Go upstairs / downstairs", which teleports to the next floor at the stair exit for its kind (straight: past the far end; L-shape: to the left of the far end; U-shape: back at the start end on the left half; spiral: above the start; going down always lands at the start). If that exit is outside every room of the target floor, the walker lands in the nearest room instead. Stair length runs along `(cos rotation, sin rotation)` in plan coordinates, climbing towards +direction. Generated walk-throughs only use doors the walker can pass (sill below 0.3 m, same rule as collision). Recorded and walk-through paths remember their floor, so preview and export light that floor's lamps.
- **Rooms**: the rooms sheet jumps to an interior point of any room on any floor.
- **Lighting** (`three/lighting.ts`): day/night, interior lamps (one point light per room, capped by quality: 4/8/14) with brightness slider, and a sun simulation. Sun position = NOAA low-precision solar algorithm (`lib/solar.ts`) for the selected Uzbekistan city (Tashkent default), date and local time (UTC+5); the house orientation slider rotates true north relative to the plan. Shadows only on medium/high quality.
- **Screenshot**: PNG of the live canvas. **360° panorama**: `CubeCamera` at the eye position → shader unwrap to a 2:1 equirectangular JPEG (2048–4096 px), viewable in a built-in drag/pinch 360° viewer.
- **Camera paths** (`lib/path.ts`): record a walk (10 Hz samples, max 120 s), or generate an orbit around the house or a room-to-room walk through door centers. Preview plays the path in the live view.
- **Video export** (`lib/encoderConfig.ts`, `lib/videoEncode.ts`, `three/exportVideo.ts`): an offscreen renderer at 854×480 / 1280×720 / 1920×1080 renders every frame of the path at 30 fps; frames are H.264-encoded with `VideoEncoder` and muxed to MP4 with mediabunny. Progress is the real count of encoded frames; cancel aborts and discards. Fallback: MediaRecorder (see `docs/INTEGRATIONS.md`).
- Captures are saved to `mediaRepo` and can be saved to the gallery (`saveToGallery`) or shared.

## Persistence
- Lighting/sun preferences: per project in `localStorage` (`usta360.tour.<projectId>`).
- Camera path: in memory for the app session (module store) — it is not written to IndexedDB (no store for it in the data model).

## Tests
`src/features/tour/__tests__`: solar position vs known astronomical values, collision & door passage, stairs and walk-through routing, path interpolation/recording, encoder config selection with a mocked `VideoEncoder`, preference sanitizing.
