# Deterministic layered asset generator

Builds pixel-registered 1536 x 1024 RGBA layers for `AUR-SID-01-R1` from the
three canonical product renders. No generative image operation is used.

```powershell
npm install
npm run build:validate
```

Output is written to `../public/layers`:

- `background.png` and `base.png`;
- five `body` layers;
- nine `metal` layers;
- two `stone` layers;
- nine `HR` and nine `HB` handle finish layers;
- a second interior scene with the same five body, nine metal, two stone and
  all H0/HR/HB handle options;
- `manifest.json`;
- mask previews, full-size QA composites and product/interior contact sheets
  under `qa`.

The handle silhouettes and shadows are extracted only from localized connected
pixel differences between H0 and the registered HR/HB source renders. All other
finishes are deterministic luminance-preserving transformations inside fixed
visible-face polygons. `M03/HF03` remain disabled visual placeholders.

`background.png` is the opaque registered H0 backplate. `base.png` contains the
fixed seams, reveals and carcass edges; variable layers are composited above it
in the exact order declared in the manifest.

The interior beauty source has no separate HR/HB beauty frames. Handles are
therefore transferred from the registered product render through a locked
four-corner homography of the common five-field front plane. This preserves
the real handle pixels, finish, highlights and local cast shadows while keeping
the original interior backplate completely unchanged. The manifest declares
`READY_PROJECTIVE_FRONT_PLANE_TRANSFER` and exposes H0/HR/HB in both scenes.
