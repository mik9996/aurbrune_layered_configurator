# Bedroom interior handle registration

This isolated helper prepares H0/HR/HB handle layers for the two bedside tables
inside `SCN-INTERIOR-BEDROOM-01`. It does not modify or rebuild Collection 01.

Run from this directory:

```powershell
node build_bedroom_handles.mjs
```

Output is written to:

`work/bedroom_handle_registration`

The canonical backplate remains `14_bedroom_interior.png` (HR). Generated H0
and HB frames are never published as complete scene backplates because they have
small global drift. Only two locked drawer-handle ROIs are consumed:

- `base/base_correction_H0.png` removes the canonical HR handles below all
  configurable material layers;
- `handles/HR|HB/HF01..HF09.png` add the selected geometry and finish above
  material layers;
- `masks/metal_handle_exclusion.png` must be subtracted from the shared METAL
  mask so the original round handles cannot be recoloured as part of the bed or
  bedside-table frame.

See `manifest.fragment.json` for the integration contract and `qa/` for the
three reconstruction frames and contact sheet.
