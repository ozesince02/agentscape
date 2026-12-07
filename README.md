# Agentscape

A live 3D world for your Claude Code agents. Each agent is a worker at a small Himalayan camp, and you can see at a glance who is busy, who is idle and who needs you.

Each Claude Code session is a trekker at a camp floating above a sea of clouds. When you give an agent a task, its worker gets up from the campfire and goes to work. Every finished task adds a stone to a teahouse that grows over the days: stone walls, then the roof, the chimney, and prayer flags. After that the workers start stacking cairns around the camp. The sky follows the real time of day, with sunrise and sunset worked out for a Himalayan location you pick.

## Quick start

Needs [Node.js](https://nodejs.org) 18 or newer.

```powershell
npm install
npm run open
```

This starts Agentscape and opens http://127.0.0.1:47821/ in your browser. Leave the terminal running. (`npm start` does the same without opening the browser.)

To close Agentscape, press **Ctrl+C** in that terminal, or close the terminal window. Closing the browser tab alone doesn't stop it. While it's closed, your Claude sessions work exactly as normal; their hooks just have nothing to report to.

### Desktop shortcut (Windows)

```powershell
npm run shortcut
```

This puts an **Agentscape** shortcut on your desktop. Double-click it and Agentscape starts (if it isn't running already) and opens in a new window of your default browser. Agentscape itself runs in a minimized window on the taskbar titled "Agentscape - close this window to stop"; close that window to stop it. You can also right-click the shortcut and pin it to the taskbar or Start.

If you move the project folder, run `npm run shortcut` again so the shortcut points to the new place.

### Try it without agents

To watch it work without real agents, run this in a second terminal:

```powershell
npm run demo
```

## Connect your Claude Code agents

```powershell
npm run hooks:install
```

This adds hooks to `~/.claude/settings.json`, which applies to Claude Code in the terminal, the desktop app and IDEs. A backup of the file is saved next to it first. Each hook is one `curl` call that sends the event to `http://127.0.0.1:47821`. If Agentscape isn't running, the call fails instantly and Claude Code carries on as normal.

New sessions show up as workers. Sessions that were already open pick up the hooks after a restart.

To remove the hooks (only the ones this project added):

```powershell
npm run hooks:uninstall
```

## What the workers do

| Agent | Worker |
|---|---|
| Session starts | Walks up the trail to camp |
| Idle | Sits by the campfire (💤 after a while) |
| You send a prompt | Goes to the teahouse wall, thinking 💭 |
| Edits files | Hammers at the wall 🔨 |
| Runs commands | Breaks rock at the stone pile ⛏️ |
| Reads or searches files | Studies the plans at the table 📜 |
| Searches the web | Looks out over the peaks with binoculars 🔭 |
| Needs your permission | Stops and waves, with an orange **needs you** bubble. The page title shows a count |
| Finishes a task | Carries a stone from the pile and sets it in place |
| Starts a subagent | A smaller helper worker appears next to it |
| Session ends | Walks back down the trail |

## Sky and location

The sky, light and stars follow your computer's clock and the sun's real position over the place picked in the top-right card: Namche Bazaar by default, or Lukla, Everest Base Camp, Gokyo, Annapurna Base Camp, Pokhara, Kedarnath, Valley of Flowers, Manali, Leh, Darjeeling or Sandakphu. Around sunrise and sunset the snow on the peaks turns pink (alpenglow).

To look at another time of day, press **T** or click **⏱ time** and drag the slider. This only previews; the camp goes back to the real time when you click **Back to live**.

## Where progress is saved

The teahouse progress is stored in `.agentscape\camp-state.json` in your user folder (for example `C:\Users\you\.agentscape`). Delete that file to start a new camp.

Settings: `PORT` changes the port (default 47821; reinstall the hooks after changing it). `AGENTSCAPE_DATA_DIR` changes where progress is saved.

## Make a Windows app

The project is set up so it can become a normal Windows app (`.exe`) with [Electron](https://www.electronjs.org/). The app code is already in `electron/main.js`: it starts the same local server and shows the camp in its own window. Electron isn't installed by default because it's a large download.

```powershell
npm install --save-dev electron electron-builder
npm run app
```

`npm run app` opens it as a desktop window. To build an installer:

```powershell
npm run build:exe
```

The installer appears in `dist/`. The app keeps its progress in its own app-data folder, separate from `npm start`.

## How it's built

```
bin/start.js        starts the local server (npm start)
src/server.js       local web server: receives hook events, streams state to the page
src/camp.js         turns hook events into worker states and counts finished tasks
scripts/hooks.js    adds/removes the Claude Code hooks
scripts/demo.js     sends pretend events for testing
electron/main.js    Windows app wrapper
public/             the page: Three.js scene and panels
  js/sky.js           sky colors, stars, sunlight from the real sun position
  js/sun.js           sun position and sunrise/sunset (SunCalc formulas)
  js/world.js         floating slab, peaks, clouds, campfire, props
  js/teahouse.js      the building plan, placed one piece per task
  js/workers.js       worker characters, poses and behavior
  js/nav.js           walking around obstacles
  js/hud.js           progress, clock, location and crew panels
```

Everything runs locally. The server only listens on `127.0.0.1` and nothing is sent anywhere else. Three.js is served from `node_modules`, so it works offline.

## Ideas

Plans for what comes next, like answering agents from the view and more landscapes (desert, restaurant kitchen, command centre), are in [IDEAS.md](IDEAS.md).
