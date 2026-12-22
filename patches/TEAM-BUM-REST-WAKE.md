# Team-Rest und Team-Wake über den ganzen Baum

Stand: 2026-12-22. Eingebaut in `dsh-experimental-tool-agent-team` (ZimaOS).

## Warum

`/team rest` legte bisher nur die **Teammitglieder** zur Ruhe (via `restTeam()` aus dem
Kernel-Paket), nicht deren **Unteragenten** (`delegate_task`-Kinder). Wenn das Fließband
angehalten werden musste — ein Totalstopp —, blieben die laufenden Worker weiterarbeiten,
und das Wiederaufwecken wurde zum Pingpong aus Benachrichtigungen.

Anordnung Mensch 2026-12-22, wörtlich: *„dass ich Rest und Resume habe und dann genau die,
die gerade am Arbeiten waren, einfach wieder angestoßen werden … geordnet das fortsetzen
ohne irgendeinen Pingpong aus Benachrichtigung oder sowas zu kriegen."*

## Was geändert wurde

`/team rest` und `/team work` in `dsh-experimental-tool-agent-team/lib/index.js`:

1. **`restTree(ctx, caller)`** — geht den ganzen Baum:
   - Teammitglieder mit armed active Ziel → `goals.disarm()` + laufende Runde unterbrechen.
   - Deren Unteragenten (via `subagents.listDescendants`) mit armed active Ziel → `goals.disarm()`.
   - Schreibt die State-Datei `~/.dsh/.tm/teams-plus/state/tree-rest.json`
     (agentId, goalId, revision, tiefe, elternId).

2. **`wakeTree(ctx, caller)`** — liest die State-Datei und schaltet **genau die
   aufgezeichneten** Agenten wieder scharf (`goals.resume`), in fester Reihenfolge
   (erst Mitglieder, dann Unteragenten). Jeder Weck-Vorgang ist **still** — nur
   `goals.resume`, keine Nachricht. Danach wird die State-Datei gelöscht.

3. **inject-Liste** um `goals` und `subagents` erweitert.

## Was das verhindert

- **Pingpong:** Aufwachende Agenten schreiben niemanden an — sie setzen ihren eigenen
  Lauf fort (aus ihrem Zielbrief). Niemand muss fragen.
- **Geordnete Reihenfolge:** Die State-Datei verzeichnet exakt, wer arbeiten durfte.
  `/team work` weckt sie in der Reihenfolge Mitglieder → Unteragenten.
- **Kein Totalverlust:** Wer schon ruhte oder kein Ziel hatte, bleibt, wo er ist.

## Bekannte Grenze (ehrlich benannt)

- **Laufende Runden:** `restTree` entwaffnet das Ziel und unterbricht die Runde, aber
  was schon in-flight ist, kann nicht mehr zurückgeholt werden — das ist die gleiche
  ehrliche Grenze, die `team_bremse` hat.
- **Nicht-live Agenten:** Ein Unteragent, der nach dem Neustart nicht mehr als Live-Agent
  registriert ist, kann nicht resumed werden (er fehlt in `ctx.agents`). Die State-Datei
  verzeichnet ihn, aber `wakeTree` überspringt ihn.

## Installation

Die Änderung liegt direkt in der installierten Datei
`/DATA/.npm-global/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-experimental-tool-agent-team/lib/index.js`.
Sie wirkt ab dem **nächsten Neustart von `dsh web`** (den der Mensch macht).

## Rollback

Die Original-Datei liegt unter `/DATA/.dsh/backups/` (vor dem Patch gesichert).
