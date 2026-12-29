# scene-player

Block type `scene`: a 3D scene that plays in steps. Own WebGL code, no CDN library. Light and dark, keyboard, touch.

The scene is plain data: shapes (box, cyl, ball, prism, tube, stl) in groups, tracks that move the groups, steps with a caption and a
camera view. Time counts in steps (2.5 = halfway through step 3), so a step's length can change without touching the tracks.
Axes: x to the right, y to the back, z up; `yaw` 0 looks from the front, 90 from the left.

- The view follows the steps until the reader turns, zooms or pans; "Follow the steps" hands it back.
- Drag turns, Shift-drag, right-drag or two fingers pan, pinch or the buttons zoom. The wheel zooms only after a click in the scene, so the page still scrolls.
- Under prefers-reduced-motion nothing glides: each step is shown as its end position.
- STLs are embedded; keep them small.

`example.json` is a small complete scene. Fields: see `manifest.json`.
