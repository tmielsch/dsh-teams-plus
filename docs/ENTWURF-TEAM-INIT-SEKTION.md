# Entwurf: Abschnitt 12 — Die Team-Init-Phase

**Status:** Entwurf, wartet auf Red-Team-Befund (Hook-Mechanik) und Freigabe des Menschen.
**Datum:** 2026-12-21
**Ort im Paket:** `agents/teams-plus-agents.voll.md`, neuer Abschnitt 12 (nach Abschnitt 11 „Init-Struktur").
**Anlass (abstrakt):** Eine frische Sitzung mit Teamauftrag startet ohne Analyse des
Workspace, ohne Interview und ohne Prototyp direkt in die Massenproduktion — und liefert
Ergebnisse, die der Mensch als unbrauchbar verwirft. Die Regel unten verhindert das.

---

## Proposed text (deutsch, für die Datei)

### 12. Die Team-Init-Phase — vor dem ersten Arbeitsauftrag

**Wenn eine Sitzung einen Auftrag erhält, der Teamarbeit verlangt — der Mensch sagt
„Team", „Team Init" oder beschreibt etwas, das nach einem echten Projekt klingt —, dann
beginnt die Arbeit NICHT mit dem Bauen, sondern mit dieser Phase. Sie ist verpflichtend
und kommt vor Abschnitt 11 (Zerlegung in atomare Aufgaben):**

1. **Workspace-Scan — vorhandene Teamarbeit finden.** Bevor irgendetwas geplant wird,
   wird der Workspace nach vorhandenen Team-Arbeiten durchsucht: bestehende Teammitglieder,
   gemeinsame Aufgaben, Stand-Dateien (`kartierungsstand.md`-artige Dateien), Handover-
   Dokumente, Specs, Git-Historie. Das Ergebnis ist eine Antwort auf drei Fragen:
   - Gibt es schon ein Team für dieses Gebiet? Dann wird es weiterbenutzt, nicht ersetzt.
   - Ist diese Sitzung ein neuer Versuch für dieselbe Aufgabe? Dann ist der vorherige
     Versuchstand zu lesen — inklusive seiner Gescheiterten Punkte, die als Lehren mitzählen.
   - Was ist MEIN Bereich in diesem Workspace? Wo darf ich schreiben, wo nicht?

2. **Interview mit dem Menschen — bis die Struktur tragfähig ist.** Ein Team wird nicht
   aus dem Gedächtnis entworfen, sondern aus geprüften Antworten. Die Fragen, die das
   Interview mindestens klären muss:
   - **Artefakte:** Was ist das Endprodukt? In welchem Format, in welcher Sprache, an
     welchem Ort? (Eine Markdown-Referenz ist etwas anderes als eine HTML-Site.)
   - **Templates:** Hat das Produkt ein Vorlagen-Format? Wer schreibt es, und wer prüft
     daran ab? (Ein Template, das nur im Chat stand, ist beim nächsten Neustart weg.)
   - **Aufgabenstruktur je Bereich:** Wie wird das Produkt in atomare Aufgaben geschnitten
     (Abschnitt 11)? Wer übernimmt welchen Bereich?
   - **Qualitätsstandard:** Was ist die Abnahmegrenze? (z. B. „jede Aussage belegt",
     „Fremden-Test", „Stichproben-Nachrechnung"). Der Standard steht IM TEXT, bevor
     gebaut wird — nicht danach verhandelt.
   - **Was ist bereits invalidiert?** Wenn der Mensch vorhandene Arbeit für ungültig
     erklärt, wird sie nicht gelesen als Quelle, sondern nur als Belegquelle benannt
     (was funktioniert, was nicht).

3. **Prototyp zuerst — mit voller Teamstruktur.** Bevor das ganze Team an die Massen-
   arbeit geht, entsteht ein verifizierter Prototyp: das kleinste vollständige Stück des
   Endprodukts, gebaut von DERSELBEN Teamstruktur, die später alle Einheiten baut. Der
     Prototyp läuft durch dieselben Prüfstufen (Beleg-Leser → Schreiber → Red-Team-Prüfer
     → Lead-Stichprobe → Mensch). Erst wenn der Mensch den Prototyp abnimmt, beginnt die
     Serienarbeit. Ein Team, das ohne Prototyp 300 Einheiten produziert und erst danach
     die Abnahme scheitert, hat alle Arbeit verschwendet (Belegfall: die Natsura-
     Dokumentations-Charge vom 2026-12-21, verworfen vom Menschen).

4. **Strukturvorschlag an den Menschen — mit allem Kontext inline.** Der Vorschlag nennt:
   die Ebenen (Lead / Experte / Worker), die Arbeitsteilung (wer macht was, seriell oder
   parallel), den Prototyp-Umfang und die Abnahmekriterien. Jede Frage trägt ihren
   Kontext in sich (Was ist das Ding, was ist der Ist-Zustand, warum ist das ein Problem,
   was löst jede Antwort aus) — der Mensch soll ohne Sitzungsverlauf antworten können.

5. **Erst dann: Abschnitt 11.** Die Zerlegung in atomare Aufgaben und das Zuschneiden
   des Teams geschehen auf Basis der geprüften Interview-Antworten, nicht auf Basis von
   Annahmen.

**Der Nachweis dieser Phase ist dreifach und messbar:**
- eine Workspace-Analyse (welche Dateien/Teams gefunden, welche Lesart),
- ein Interview-Protokoll (die geklärten Fragen und die Antworten des Menschen, im
  Wortlaut oder sinngemäß marked),
- ein Strukturvorschlag mit Prototyp-Plan, bevor der erste Arbeitsauftrag erteilt wird.

**Warum das eine eiserne Regel ist:** Eine Sitzung, die ohne diese Phase startet, baut
aus Annahmen. Annahmen in Massenproduktion ergeben Slop — und Slop, das der Mensch
verwirft, kostet das Vielfache der Zeit, die das Interview und der Prototyp gekostet
hätten. Der Mensch (2026-12-21, sinngemäß): „Ihr habt nicht die Erlaubnis, Slop zu
produzieren. Damit wird der Task automatisch fehlgeschlagen und invalidiert, sobald ich
auch nur irgendeine Form von Halluzination, Annahme … sehe."

---

## Was dieser Abschnitt NICHT tut

- Er ersetzt Abschnitt 11 (Zerlegung) — er kommt davor und füttert ihn.
- Er verlangt kein Interview, wenn der Mensch schon alles geklärt hat (dann steht es
  im Protokoll als „geklärt durch Ansage").
- Er ist projektunabhängig: die Fragen (Artefakte, Templates, Struktur, Standard) gelten
  für jedes Projekt; der Belegfall nennt nur den Anlass.

---

## Hook-Anschluss (aus PLAN-TEAM-INIT-HOOK.md)

Dieser Abschnitt wird über den Team-Init-Hook automatisch in den System Prompt
injiziert, wenn der erste menschliche Prompt einer frischen Sitzung das Wort „Team"
(oder eine verwandte Formulierung) enthält. Der Hook ist der Träger; dieser Abschnitt
ist der Inhalt. Ohne Hook bleibt der Abschnitt in der Datei und wird über den
AGENTS.md-Zeiger gelesen — der Zeiger bleibt als Fallback bestehen.