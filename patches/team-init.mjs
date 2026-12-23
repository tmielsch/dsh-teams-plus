/**
 * team-init — das Team-Init-Protokoll und die Teamregeln im Systemprompt.
 *
 * WAS DER MENSCH WOLLTE (Anordnung 2026-12-21, sinngemäß wörtlich):
 * „Jede Aufgabe, egal welche, braucht als Allererstes den Zerlegungsschritt: die Aufgabe
 * wird definiert, der Problemrahmen erfasst, in Teilbereiche zerlegt, Gotchas antizipiert.
 * Dann erst die Frage: lohnt sich ein Team? Wenn ja — abgeholt werden, nicht selbst
 * entscheiden. Und wenn ein Team beschlossen ist,MUSS die komplette Teamarbeitsweise
 * gelesen werden und darf danach nicht mehr compacted werden. Nur die Brainstorming-Phase
 * darf compacted werden."
 *
 * WARUM KEIN SCHUSSWORT-HOOK (Entscheidung des Menschen, 2026-12-21):
 * Ein `if (text.includes("Team"))`-Code ist der falsche Weg. Das Routing — einzelne
 * Aufgabe oder Aufgabenkomplex? — ist keine Maschinenscheidung, sondern eine
 * SELBSTFRAGE, die jede Session stellt, bevor sie baut. Der Hook liefert dafür die
 * Regel (Section 12 unten), nicht einen Trigger.
 *
 * WARUM systemPrompt.section() UND NICHT context() ODER AGENTS.md:
 * - `systemPrompt.context()` ist der Runtime-Context-Kanal: er wird bei
 *   `includeRuntimeContext:false` verworfen (`dsh-system-prompt/lib/index.js:313,348`)
 *   und trägt die Aufschrift „This snapshot supersedes earlier runtime-context
 *   snapshots" (`:135`). Eiserne Regeln gehören nicht dorthin.
 * - `~/.dsh/AGENTS.md` wird als `user/message` mit `source.kind "agent-instructions"`
 *   injiziert (`dsh-agent-instructions/lib/index.js:767,785`); eine Kompaktierung darf
 *   genau diese Nachricht wegschatten.
 * - `systemPrompt.section()` landet im Systemprompt auf Surface-Knoten 0
 *   (`system/message`), und die Kompaktierung startet erst bei Knoten 1
 *   (`dsh-compaction-basic/lib/index.js:415`: `firstIdx = systemHead(...) === undefined
 *   ? 0 : 1`; Knoten 0 ist nie im compaktierbaren Bereich, `:640` verweigert jedes
 *   Rewrite). DAMIT IST DIESE SECTION PER KONSTRUCTION FREEZE-GESCHÜTZT — sie ist der
 *   technische Träger des „Kontext-Freeze" des Menschen.
 *
 * ZWEI SECTIONS:
 * 1. `teams-plus:init` — das Init-Protokoll (universal, immer sichtbar, freeze).
 *    Es regelt: Aufgabe definieren → Routing-Frage → Brainstorming → Zerlegung →
 *    Team-Vorschlag → bei Zusage Pflichtlektüre + Freeze.
 * 2. `teams-plus:regeln` — die komplette Teamarbeitsweise (die Datei
 *    `agents/teams-plus-agents.voll.md`), freeze-geschützt. Sie wird nur injiziert,
 *    wenn die Sitzung zu einem Team mit MINDESTENS EINEM Mitglied gehört (gleicher
 *    Guard wie `roster-im-prompt.mjs`). Vor der Team-Entscheidung bleibt sie weg,
 *    damit keine Sitzung mit Ballast belastet wird.
 *
 * KEIN REJECT: Der Hook verändert nur den Prompt. Er verwirft nie einen Schritt.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

export const name = "team-init";
export const inject = ["systemPrompt", "agents", "agentTeams"];

/**
 * Die Regel-Datei an mehreren möglichen Orten finden. Der Patch wird je nach
 * Installation aus dem Repo, aus einem installierten Paket (node_modules) oder
 * über einen Symlink geladen — `import.meta.url` zeigt dann auf den realen Pfad.
 * Deshalb wird NICHT nur ein Ort geraten, sondern eine Kandidatenliste geprüft.
 * Die erste Datei, die existiert und Abschnitt 11 enthält, gewinnt.
 */
function findeRegelnDatei() {
  const pakietRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const kandidatespfade = [
    join(pakietRoot, "agents", "teams-plus-agents.voll.md"),          // Repo- oder Paket-Layout
    join(homedir(), ".dsh", ".tm", "teams-plus", "agents", "teams-plus-agents.voll.md"), // Datenordner
  ];
  for (const pfad of kandidatespfade) {
    try {
      if (existsSync(pfad)) {
        const inhalt = readFileSync(pfad, "utf8");
        // Nur die Fassung mit der Init-Struktur (Abschnitt 11) ist die richtige.
        if (inhalt.includes("### 11.")) return pfad;
      }
    } catch {
      // Nächster Kandidat.
    }
  }
  return null;
}

let regelnPfad = findeRegelnDatei();

/**
 * Der Text der Init-Protokoll-Section. Abstrakt, projektunabhängig — der Belegfall
 * (Natsura-Doku, 2026-12-21) steht nur als Anlass in den Docs, nicht hier.
 */
const INIT_PROTOKOLL = `## Team-Arbeit: Das Init-Protokoll (verbindlich, vor JEDEM Bau)

**Diese Regel gilt der ersten Handlung jeder Sitzung mit Auftrag — unabhängig vom
Projekt —, bevor irgendetwas gebaut wird. Sie ist keine Empfehlung.**

### Phase 1 — Die Aufgabe definieren

Bevor gebaut wird, wird die Aufgabe selbst erfasst: Was ist das Problem? Warum
machen wir das? Was ist das Endprodukt? Eine Aufgabe, die nicht als Problem
benannt werden kann, ist noch keine Aufgabe.

### Phase 2 — Die Routing-Frage (die Selbstfrage jeder Session)

Jede Session stellt sich bei JEDER Aufgabe die Frage:

> **Ist das eine einzelne Aufgabe oder ein Aufgabenkomplex?**

- **Einzelne Aufgabe** — direkt und klar umrissen („wie ist das Wetter morgen",
  „führe diesen Befehl aus", „lies diese eine Datei"): einfach erledigen, kein
  Team, keine Struktur, keine Rückfrage.
- **Aufgabenkomplex** — mehrere Schritte, mehrere Fachrichtungen, offen, monumenta
  („schreibe die Dokumentation", „baue das System"): weiter zu Phase 3.

**Diese Frage ist die Magic Phrase.** Sie wird nicht durch ein Schlüsselwort
getriggert, sondern von der Session selbst gestellt, bevor gebaut wird.

### Phase 3 — Brainstorming (der Rahmen)

Der Rahmen wird mit dem Menschen geklärt — ein kreatives Hin und Her, kein
Abnicken: Was ist das Ziel? Wo sind die Grenzen? Was hängt wovon ab? Was ist
bereiche vorhanden (andere Teams, vorherige Versuche, Bestand)? Der Mensch
spricht aus einem Kontext — erst das Bild, dann die Arbeit.

**Ressourcen werden GEFRAGT, nicht geraten.** Bevor ein Team gebildet wird und
bei jeder neuen Charge/Aufgabe gilt: Der Mensch wird gefragt, **ob es Ressourcen
gibt, die benutzt werden sollen** — auch wenn eine Registerliste vollständig zu
sein scheint. Jede Datei, die in Frage kommen könnte, wird benannt und gefragt,
ob sie gehört; nicht still als Belegquelle angenommen und nicht still weggelassen.
Der Mensch führt dieses Prozedere, damit er sich das nicht jedes Mal merken muss.

### Phase 4 — Zerlegung und Antizipation

Der Rahmen wird in sinnvolle Teilbereiche zerlegt (atomare Aufgaben: eine Einheit
= eine ganze Session wert). **Möglichst viele Gotchas werden von vornherein
antizipiert** — nicht erst beim Bauen entdeckt. Die Zusammenhänge zwischen den
Teilen werden benannt.

### Phase 5 — Der Team-Vorschlag

Erst NACH der Zerlegung stellt sich die Frage: **lohnt sich ein Team?**

- Ergibt die Zerlegung nur wenige, klar umrissene Schritte → kein Team, die
  Session erledigt sie selbst.
- Ergibt sie einen Themenkomplex mit mehreren Fachrichtungen → **aktiv vorschlagen,
  ein Team einzurichten**. Der Mensch wird abgeholt: „Das sieht nach einem
  Themenkomplex aus — meinst du nicht, wir sollten dafür ein Team einrichten?"
  Die Entscheidung liegt beim Menschen, nie bei der Session allein.

**Diese Phasen sind KEIN Ersetzen-des-Lesens existierender Dokumente.** Auch wenn
ein Teamplan, ein Zielbrief, ein Brett oder Auftrag-Dokumente schon existieren,
sind Phase 3 (Brainstorming) und Phase 5 (Team-Freigabe) echte Schritte: der
Mensch wird abgeholt, entscheidet, und erst danach wird gebaut. Ein
\`spawn_teammate\` oder \`delegate_task\` ohne menschliches Ja in der laufenden
Sitzung ist verboten — auch wenn ein Dokument es zu erlauben scheint. Vorhandene
Dokumente sind Material für das Brainstorming, kein Ersatz dafür.

**Beim Team-Vorschlag wird auch das Auflösungslevel ausgelotet.** Wie fein wird
delegiert — eine Einheit pro Gegenstand, pro Teilbereich, oder ein Experte je
Gegenstand mit eigenen Facharbeitern? Dieses Ausloten ist fester Teil der
Team-Routine: bei jeder Teambildung wird es mit dem Menschen geklärt, nicht aus
einer alten Struktur übernommen und nicht übersprungen.

**Die Modellstruktur wird in der Init-Phase festgelegt.** Welche Modelle die
Teammitglieder (Experten und Worker) nutzen, ist eine Entscheidung der Init-Phase,
keine Entscheidung des ersten Spawns. Wer spawnnt, lässt \`provider\` und \`model\`
in der Regel weg, damit die Route der Lead-Sitzung geerbt wird — es sei denn, der
Mensch hat für dieses Team ein anderes Modell festgelegt. Ein versehentlich auf
einem fremden Modell gespawnntes Mitglied wird gestoppt, bevor es arbeitet, und
neu auf der festgelegten Route gestartet.

### Phase 6 — Bei Zusage: Pflichtlektüre und Kontext-Freeze

Wenn ein Team beschlossen ist, gilt:

1. **Die komplette Teamarbeitsweise wird als Pflichtlektüre gelesen** — die
   vollständigen Regeln (Rollen, Delegation, Kommunikation, Init-Struktur) stehen
   automatisch in der Section \`teams-plus:regeln\` dieses Systemprompts.
2. **Kontext-Freeze:** Diese Regeln und die Teamstruktur sind eingefroren. Sie
   dürfen NICHT mehr compacted, verändert oder uminterpretiert werden. Nur die
   Brainstorming-Phase (Phase 3) darf während der Arbeit compacted werden.
3. **Jede neue Sitzung des Teams** liest dieselben Regeln und kennt dieselbe
   Struktur — sie wird nicht neu verhandelt.

**Warum das eiserne Regel ist:** Eine Sitzung, die ohne dieses Protokoll startet,
baut aus Annahmen. Annahmen in Massenproduktion ergeben Slop. Der Mensch (2026-12-21,
sinngemäß): „Ihr habt nicht die Erlaubnis, Slop zu produzieren. Damit wird der Task
automatisch fehlgeschlagen und invalidiert, sobald ich auch nur irgendeine Form von
Annahme sehe."`;

let regelnCache = null;
let regelnCacheZeit = 0;

function liesRegeln() {
  // Einmal gelesen und für 60s gecacht (Datei ist statisch; Cacht verhindert
  // Massen-Leszugriffe bei jeder Prompt-Zusammenstellung).
  const jetzt = Date.now();
  if (regelnCache !== null && jetzt - regelnCacheZeit < 60000) return regelnCache;
  if (regelnPfad === null) return null;
  try {
    regelnCache = readFileSync(regelnPfad, "utf8");
    regelnCacheZeit = jetzt;
    return regelnCache;
  } catch {
    return null;
  }
}

export function apply(ctx) {
  const systemPrompt = ctx.get?.("systemPrompt");
  const agents = ctx.get?.("agents");
  const teams = ctx.get?.("agentTeams");
  if (systemPrompt === undefined || agents === undefined) return;

  // Section 1: das Init-Protokoll — universell, immer sichtbar, freeze-geschützt.
  const abInit = systemPrompt.section({
    name: "teams-plus:init",
    order: 120,
    interpolate: false,
    text: () => INIT_PROTOKOLL,
  });

  // Section 2: die Teamarbeitsweise — nur wenn die Sitzung zu einem Team gehört.
  const abRegeln = systemPrompt.section({
    name: "teams-plus:regeln",
    order: 121,
    interpolate: false,
    text: () => {
      try {
        const agent = typeof agents.currentInitiator === "function"
          ? agents.currentInitiator()
          : undefined;
        if (!agent) return "";
        const mitglieder = teams?.listMembers?.(agent);
        if (!Array.isArray(mitglieder)) return "";
        // Gleicher Guard wie roster-im-prompt: nur wenn echte Teammitglieder da sind.
        const teammates = mitglieder.filter((m) => m && m.role === "teammate");
        if (teammates.length === 0) return "";
        const regeln = liesRegeln();
        if (regeln === null || regeln.trim() === "") return "";
        return "## Team-Arbeitsweise — VERPFLICHTEND (eingefroren, nicht compacten)\n\n" + regeln.trim();
      } catch {
        return "";
      }
    },
  });

  return () => {
    if (typeof abInit === "function") abInit();
    if (typeof abRegeln === "function") abRegeln();
  };
}