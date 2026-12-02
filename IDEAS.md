# Agentscape: ideas

Ideas for where Agentscape goes next. Nothing here is built yet.

## 1. Talk to agents from the Agentscape view

Today Agentscape only watches. The idea: click a worker and act on it right there.

- **Answer permission requests.** When a worker is waving with **needs you**, click it to see what it wants to run (the tool and its command or file), then press **Allow** or **Deny**.
- **Give the next instruction.** Type a prompt for a worker, like "now write the tests". The agent picks it up when it finishes its current task.
- **Worker card.** Clicking a worker opens a card with its project, what it's doing now, how long it has been at it, and its recent tools.

**How it could work** (check against the current Claude Code hooks docs before building):

- Permission answers: the `PermissionRequest` hook can return an allow/deny decision. The hook would wait (long-poll the Agentscape server) for your click, up to a time limit. If you don't answer in Agentscape, or Agentscape isn't running, the normal permission prompt shows as it does today, so nothing ever gets stuck.
- Next instructions: the `Stop` hook can tell Claude to keep going, with a reason that becomes its next instruction. So when a worker finishes, its hook asks Agentscape "anything queued for me?" and, if you typed something, the agent continues with it.
- Another route: start a prompt in an existing session in the background with `claude -p --resume <session-id>`. That one doesn't show up in an open interactive window, so the hook route is better for live sessions.
- Safety: right now anything on this computer could post to Agentscape. Once it can approve actions, add a secret token that only the hooks and the page know, and keep it bound to `127.0.0.1`.

## 2. Multiple landscapes

Pick the world your agents work in. Same agents and states, different setting.

### Landscape ideas

| Landscape | Setting | What gets built as tasks finish | Activities |
|---|---|---|---|
| **Himalayas** (today) | Floating mountain camp above the clouds | Stone teahouse → roof → chimney → prayer flags → cairns | Hammering the wall, breaking rock, plans table, binoculars at the lookout. Idle by the campfire |
| **Desert** | Dunes, an oasis with palms, rock arches, heat haze by day, a huge starry sky at night | Sandstone caravan stop: walls → tower → shade canopies → lanterns | Laying sandstone blocks, digging at the quarry, reading maps in a tent, a telescope on a dune. Idle by the oasis under palms |
| **Restaurant kitchen** | Busy open kitchen with a dining room you can see through the pass. Day/night shows through the windows, and evenings bring a dinner rush | Each task is a dish served. The restaurant grows: more tables, plants, a neon sign, a second floor | Edit files = cooking at the stove, run commands = chopping at the prep counter, read = checking the recipe book, web = taking deliveries. **Needs you** = a chef ringing the "order up" bell. Idle = coffee break out back |
| **Special-operations command centre** | Dim tactical ops room with a big wall map, screens, a briefing table. Generic, no real unit names or insignia | Each task is a mission complete: a pin on the world map, a light on the status board. Unlocks new screens and gear | Edit = typing at terminals, commands = radio comms, read = intel files at the map table, web = drone/satellite feed. **Needs you** = operator turns and raises a hand: "awaiting orders" |

More to consider later: space station, pirate ship, farm through the seasons, underwater research lab, city construction site, factory floor.

### How it could be built

Split what's Himalaya-specific out of the engine, so each landscape is a "theme" folder:

- **World**: ground, backdrop, props, lighting style (outdoor sky vs. indoor lights with windows).
- **Build plan**: the list of pieces added as tasks finish (today's `teahouse.js`).
- **Places**: where each activity happens (today: wall, stone pile, plans table, lookout, campfire).
- **Workers**: outfit and props (beanie and pickaxe vs. chef's hat and knife vs. headset and tablet).
- **Words**: labels like "Stone walls", "placing a stone", "resting by the fire".

The server and hooks stay the same for every theme. Open questions: one progress counter shared by all landscapes, or separate progress per landscape? And should different projects be able to live in different landscapes at the same time?

## Smaller ideas

- Ambient sound: wind and fire crackle in the mountains, kitchen clatter in the restaurant. Off by default.
- A bell or chime when a worker needs you, even when the window is in the background.
- A daily summary: tasks finished, busiest agent, what got built.
- Weather that follows agent health, for example clouds rolling in when tools keep failing.
- Show agents from more than one computer in the same world.
