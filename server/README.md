# Obscure Detritus API

The shared data behind the toolkit: World Eater's world and Soul Moulder's souls.
Python standard library only, one file: `od_api.py`. Anyone can read and edit; every visitor is
rate-limited and each text is capped at 1000 characters. Setting `OD_KEY` locks world editing behind a passphrase.

On the server everything lives in one folder:

```
/opt/obscuredetritus/
├── od_api.py          the program
├── world/
│   ├── world.json     working copy (each entry has an id so simultaneous edits don't clash)
│   └── world.md       readable copy, rewritten after every change
├── souls/
│   └── <name>.md      one file per soul, in the Soul Moulder template; its last section is the soul's inventory
├── stage_directions/
│   ├── orchestrator.md  the Orchestrator as a character (all four files are edited in the Orchestrator page)
│   ├── rules.md       rules every agent follows, e.g. the output format
│   ├── tools.md       every tool agents can have, which ones are default
│   └── play_structure.md  how an event is paced: tick length, beats with durations, conditions and actions
└── maps/
    └── <name>/        one folder per map
        ├── map.json   the drawing (name, size, tiles)
        ├── walls/     X_Y.md: the graffiti on wall X,Y (persists between runs)
        └── notes/     X_Y.md: the note on cell X,Y, a random text from the Are.na channel npc-dialogues
```

- Read by agents: `https://api.obscuredetritus.online/world.md`, `…/souls/<name>.md`, `…/maps/<name>.json` (the whole map), `…/maps/<name>/walls/X_Y.md` and `…/maps/<name>/notes/X_Y.md`
- Changed by agents during a run (`POST …/maps/ops`, shared limit of 60 a minute):
  - spray a wall: `{"op": "write", "slug": "<map>", "x": 4, "y": 2, "text": "up to 40 characters"}` (empty text wipes it)
  - pick a note up: `{"op": "pick", "slug": "<map>", "x": 6, "y": 7, "soul": "<soul>"}` → the note leaves the map for good and goes into the soul's inventory (the last section of `souls/<soul>.md`)
  - put a note down: `{"op": "drop", "slug": "<map>", "x": 6, "y": 8, "soul": "<soul>", "item": 0}` → inventory item 0 becomes a note on that floor, wall or corridor
  - play the piano: `{"op": "play", "slug": "<map>", "x": 3, "y": 1, "soul": "<soul>", "score": "tempo 90: C4 q, E4 q, G4 h"}` → needs the play_piano tool and a piano at x,y; up to 1 minute; `GET …/status` shows "playing the piano" while it lasts and `…/status/ID.mid` serves the MIDI; nothing is kept afterwards
- Used by the pages: see the top of `od_api.py`
- Backups every 12 hours (00:00 and 12:00): `/var/backups/obscuredetritus/od-DATE.tar.gz`, kept 14 days
- Settings: `/etc/obscuredetritus.env` (root only) · service: `obscuredetritus`

A soul file can be edited by hand on the server as long as it keeps the template's `*   **Label:**` layout.

## Run locally

Start the "world-api" preview (or `OD_DATA=server/data python3 server/od_api.py`).
World Eater and Soul Moulder on `localhost:8000` talk to `127.0.0.1:8787` automatically.

## Deploy on Contabo

1. In Spaceship DNS for obscuredetritus.online add an **A** record: host `api`, value = the server's IP.
2. Copy this folder to the server and run the setup once as root:

```bash
scp -r server root@SERVER_IP:/root/od
ssh root@SERVER_IP "bash /root/od/deploy/setup.sh"
```

It installs Caddy (HTTPS) and the `obscuredetritus` service. To restore a backup:

```bash
ssh root@SERVER_IP "systemctl stop obscuredetritus && tar -xzf /var/backups/obscuredetritus/od-YYYY-MM-DD_HH00.tar.gz -C /opt/obscuredetritus && systemctl start obscuredetritus"
```

To update the code later: copy `od_api.py` to `/opt/obscuredetritus/` and run `systemctl restart obscuredetritus`.
