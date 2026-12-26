# Worker

Runs on a home network and makes outgoing connections only. It sends requests to a *relay*: any server on `RELAY_URL` that accepts the Anthropic Messages format (`POST /v1/messages`, key in `x-api-key`) with a JSON schema in `output_config.format`.

| Job | What it does |
|---|---|
| `writing-marks`, `writing-errors` | marks a text on the four official criteria; lists its errors |
| `transcribe`, `speaking` | speech to text on this machine, then feedback on the transcript |
| `generate`, `verify` | writes questions on a repeated mistake, then solves them blind; keeps those with the same single answer |

It looks for jobs every 10 seconds from 12:00 to 22:00 and while the app is in use, otherwise every 30 minutes, so that Neon's free plan can sleep. A busy relay or an empty Claude quota postpones a job; other failures are retried four times.

## Run

Needs in `.env.local`: `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `RELAY_URL`, `RELAY_TOKEN`. Speech to text: `faster-whisper` in `~/.local/opt/stt` (or set `STT_PYTHON`).

- One pass: `npm run worker -- --once`
- Measure the AI marker on the 12 scripts marked by Cambridge: `npm run worker -- --once --calibrate` (12 relay calls; the result is on the Statistics page)
- As a service:
  ```bash
  cp worker/c1advanced-worker.service ~/.config/systemd/user/
  systemctl --user enable --now c1advanced-worker
  sudo loginctl enable-linger $USER   # keeps it running after logout and reboot
  journalctl --user -u c1advanced-worker -f
  ```
