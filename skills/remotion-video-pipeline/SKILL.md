---
name: remotion-video-pipeline
description: Build programmatic videos, motion graphics, and audio-synced timelines using Remotion (React), FFmpeg, and deterministic frame-accurate rendering.
---

# Programmatic Video & Motion Pipeline

Use this skill when generating data-driven videos, UI demos, captions, or animated compositions with code.

## Workflow
1. **Composition Design**: Define explicit `width`, `height`, `fps`, and `durationInFrames` per scene; use `<Sequence>` and `interpolate()` / `spring()` for deterministic timing.
2. **Audio & Caption Sync**: Align visual cuts to measured audio timestamps/BPM rather than arbitrary frame guesses.
3. **Rendering & QA**:
   - Verify single-frame renders (`npx remotion still`) for layout/overflow before full MP4 render.
   - Check output duration, audio stream presence, and pixel format (`yuv420p`) via `ffprobe`.
