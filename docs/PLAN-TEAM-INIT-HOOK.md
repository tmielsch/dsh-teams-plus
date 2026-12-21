# Plan: Team-Init-Hook für dsh-teams-plus

**Status:** Entwurf — bereit für Red-Team-Prüfung
**Datum:** 2026-12-21
**Auftrag des Menschen (Wortlaut):** „Es muss halt so sein, dass die Erwähnung Team sofort das Laden aller Team-Instructions triggert. Ohne Wenn und Aber sofort. Das ist die Hook, die das sofort trippen muss. Nicht irgendein, ja, wenn das eine schwere Aufgabe ist, dann vielleicht oder so ein Bullshit. So, nee, nee, nee."

---

## 1. Problem

Die aktuelle `teams-plus-agents.md` wird über einen Zeiger in `~/.dsh/AGENTS.md` in neue Sessions injiziert. Der Zeiger sagt:

> „Wenn der Nutzer etwas beschreibt, das nach einem echten Projekt klingt — mehrere Schritte, mehrere Fachrichtungen, länger als ein Handgriff —, lies zuerst die vollen Anweisungen."

Das ist eine **Bitte**, kein **Zwang**. Eine neue Session kann den Zeiger übersehen, weil sie nicht erkennt, dass die Aufgabe „nach einem echten Projekt klingt". Die Folge: Das Team wird ohne die Team-Init-Phase aufgesetzt, und die Auftragsergebnisse sind nutzlos.

Der Mensch verlangt: **Das Wort „Team" im ersten Prompt einer Session muss sofort das Laden aller Team-Instructions auslösen — deterministisch, ohne Interpretationsspielraum.**

---

## 2. Ziel

Ein Patch (`team-init-hook.mjs` oder ähnlich), der:

1. **Beim ersten menschlichen Prompt einer neuen Session** prüft, ob das Wort „Team" (case-insensitive, auch „teams", „Team-Init", „team init") vorkommt.
2. **Wenn ja:** Die vollständigen Team-Instructions (`teams-plus-agents.voll.md`) werden sofort in den System Prompt injiziert — nicht als „lies diese Datei", sondern als **bereits geladener Inhalt**.
3. **Bei allen DSH-Installationen** mit diesem Plugin funktioniert — keine projektspezifische oder hostspezifische Konfiguration.
4. **Keine Abhängigkeit von der Interpretation** des Modells: Der Hook ist Code, kein Prompt.

---

## 3. Technischer Ansatz — Optionen

### Option A: Prompt-Injektor über `systemPrompt.context()`

Der Patch registriert eine `systemPrompt.context()`-Funktion (wie `roster-im-prompt.mjs`), die:

- Beim Prompt-Zusammenbau prüft, ob die aktuelle Session eine neue Session ist (kein Verlauf) und der erste menschliche Prompt das Wort „Team" enthält.
- Wenn ja: gibt den Inhalt von `teams-plus-agents.voll.md` als Prompt-Context zurück.

**Vorteil:** Nutzt denselben Mechanismus wie der bestehende `roster-im-prompt`-Patch.
**Risiko:** Unklar, ob `systemPrompt.context()` Zugriff auf den aktuellen Nutzertext hat. Wenn nicht, ist Option A nicht umsetzbar.

### Option B: Event-basierter Hook

Der Patch lauscht auf ein Event, das feuert, wenn ein menschlicher Prompt an eine neue Session gesendet wird (z. B. `session/user-message` oder `agent/inbox/inserted`). Wenn das Wort „Team" erkannt wird, wird der Prompt-Context nachträglich manipuliert oder eine Nachricht an den Agenten geschickt.

**Vorteil:** Deterministisch, kein Prompt-Zusammenbau-Risiko.
**Risiko:** Erfordert Kenntnis der exakten Event-Struktur in DSH. Möglicherweise nicht öffentlich dokumentiert.

### Option C: AGENTS.md-Block ersetzen durch Inline-Inhalt

Statt des Zeigers in `~/.dsh/AGENTS.md` wird der **vollständige Inhalt** von `teams-plus-agents.voll.md` direkt in den AGENTS.md-Block geschrieben. Jeder Prompt bekommt dann automatisch die Team-Instructions.

**Vorteil:** Maximale Deterministik — kein Hook nötig, der Inhalt ist immer da.
**Risiko:** Der AGENTS.md-Block wächst stark; Sessions, die kein Team brauchen, tragen Ballast. Der Mensch hat „ohne Wenn und Aber sofort" gesagt, aber das muss nicht heißen „bei jedem Prompt".

### Option D: Tool-Wrapper oder Tool-Guard

Ein Patch registriert einen `tools.guard` oder ein eigenes Tool, das beim ersten Tool-Call einer Session prüft, ob „Team" im Prompt stand, und dann die Instructions lädt.

**Vorteil:** Funktioniert unabhängig vom Prompt-Zusammenbau.
**Risiko:** Der Mensch will „sofort" — ein Tool-Call ist nicht der erste Prompt, sondern schon später.

---

## 4. Empfohlener Ansatz

**Option A** ist der natürlichste Weg, aber nur wenn `systemPrompt.context()` Zugriff auf den Nutzertext hat. **Option B** ist der zuverlässigste Weg, wenn die Event-Struktur bekannt ist.

**Der Red-Team-Auftrag** muss klären:

1. Hat `systemPrompt.context()` Zugriff auf den aktuellen menschlichen Prompt? (Code lesen in `@deepseek-ai/dsh-system-prompt`.)
2. Gibt es ein Event, das beim ersten menschlichen Prompt einer Session feuert? (Code lesen in `@deepseek-ai/dsh-agent-loop` oder `@deepseek-ai/dsh-api-session-controller`.)
3. Wie wird sichergestellt, dass der Hook nur beim **ersten** Prompt feuert, nicht bei jedem Follow-up?
4. Wie wird verhindert, dass Sessions ohne Team-Bedarf mit Ballast belastet werden?

---

## 5. Abgrenzung

- **Kein** Ersatz für die bestehende `teams-plus-agents.md`-Struktur. Der Hook ergänzt sie, ersetzt sie nicht.
- **Kein** Eingriff in die DSH-Kern-Pakete. Der Hook ist ein Plugin-Patch, like `roster-im-prompt.mjs`.
- **Kein** projektspezifisches Verhalten. Der Hook ist im Paket und gilt für alle Installationen.

---

## 6. Nächste Schritte

1. **Red-Team-Prüfung** dieses Plans: technische Machbarkeit, Risiken, bessere Alternativen.
2. **Entscheidung** des Menschen: Welchen Ansatz wählen?
3. **Umsetzung** des Hooks als Patch im Repo `tmielsch/dsh-teams-plus`.
4. **Test** in einer frischen Session: Prompt „Team Init" → Instructions automatisch geladen?
5. **Versionierung** und Release als `.tgz`.

---

**Autor:** Lead-Sitzung Natsura-Docs-Neustart, 2026-12-21.