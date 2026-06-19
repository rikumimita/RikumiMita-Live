# OBS Setup Guide

Rikumi Mita is designed to run as a Browser Source in OBS. This guide walks you through the setup.

## Prerequisites

- OBS Studio 28+ (for browser source transparency support)
- The Rikumi Mita stack running (`docker compose up`)

## Step 1: Add Rikumi as a Browser Source

1. In OBS, right-click the **Sources** panel → **Add** → **Browser**.
2. Name it "Rikumi Mita".
3. Properties:
   - **URL**: `http://localhost:3000`
   - **Width**: `1920`
   - **Height**: `1080`
   - **FPS**: `30`
   - ✅ **Shutdown source when not visible** (optional, saves resources)
   - ✅ **Refresh browser when scene becomes active** (optional)
4. Click **OK**.

The avatar should now appear in your OBS scene with a transparent background — your existing scene shows through.

## Step 2: Position + Size

- Drag the browser source to position Rikumi where you want her.
- Use the corner handles to resize. The source is 1920×1080 by default — scale it down to fit your scene.

## Step 3: Recommended Scene Structure

For a typical stream, create a scene with these layers (bottom to top):

1. **Game capture** or **screen capture** (your gameplay / desktop)
2. **Camera** (your webcam, if you have one)
3. **Rikumi Mita** (browser source — transparent background)
4. **Stream overlays** (alerts, chat widget, etc. — your existing OBS overlays)

Rikumi's overlays are OFF by default so they don't conflict with your existing OBS overlays. Enable them in the 🎨 Overlays panel if you want Rikumi's own overlays (cute/goth/cozy/neon themes).

## Step 4: Camera Angles

Rikumi has 3 camera angles you can switch between:

- **Full** (`F` button in the main bar) — entire body, establishing shot
- **Upper** (`U` button) — mid-torso to head, talking-head cam
- **Corner** (`C` button) — small avatar in the bottom-right corner

Click the F/U/C buttons in the bottom bar to switch. Or enable the 🎥 Camera panel for more control (auto-cycle, free camera mode).

## Step 5: Hide the UI for clean output

Press `Esc` or click the 👁 button in the main bar to hide ALL overlays + the main bar. The avatar stays visible. Press `Esc` again to bring the UI back.

This is useful when you want a clean shot of just Rikumi without any controls visible.

## Step 6: Connect OBS to Rikumi (optional)

Rikumi can control OBS via the OBS WebSocket. This lets her switch scenes, toggle sources, etc. based on what's happening in chat.

1. Install the **OBS WebSocket** plugin (built into OBS 28+).
2. In OBS: **Tools** → **WebSocket Server Settings** → enable + set a password.
3. In Rikumi's Settings → Integrations → OBS:
   - Enable OBS
   - URL: `ws://host.docker.internal:4455` (or your OBS machine's IP)
   - Password: your OBS WebSocket password
4. The whitelist controls which OBS actions Rikumi is allowed to take. Edit it in Settings → Integrations → OBS, or query `GET /api/obs/actions` for the full list.

Rikumi can now emit `[OBS:action=SetCurrentScene,scene=Dance Cam]` triggers in her responses to switch scenes.

## Troubleshooting

### Avatar doesn't appear
- Check the browser source URL is correct (`http://localhost:3000`).
- Check the dev server / Docker container is running.
- Open the URL in a regular browser to verify it loads.

### Background isn't transparent
- The default background is "transparent". If it's not, open Settings → Scene → Background → "transparent".
- In OBS browser source properties, make sure no custom CSS is forcing a background color.

### Avatar is too big / too small
- Use the camera angle buttons (F/U/C) to change framing.
- Use the 🎥 Camera panel → Free Camera mode for manual control (drag to orbit, wheel to zoom).
- Or resize the browser source in OBS.
