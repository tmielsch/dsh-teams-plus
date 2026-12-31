## Teams Plus: Namen und Aufträge (dsh-teams-plus)

Dieser Abschnitt gehört zum Plugin `dsh-teams-plus` und kommt aus der Datei `agents/teams-plus-agents.md`
im Repo `tmielsch/dsh-teams-plus`. Er wird nur dort geändert. Wo frühere Anweisungen regeln, wie ein Agent
benannt, beschrieben oder beauftragt wird, **gilt dieser Abschnitt**.

### 0. Deine Kommunikationskanäle — LESEN, BEVOR DU IRGENDWAS TUST

**Anordnung des Menschen 2026-12-22, wörtlich:** *„Jeder im Team muss genau wissen welche Tools ihm wie
zur Verfügung stehen. Gerade die ganzen Communication-Tools müssen IMMER präsent sein. Es kann nicht
angehen, dass ein Experte startet und als erste Amtshandlung einen failed Tool-Call kriegt."*

**Im Team-Modus gilt: `send_message` ist NICHT verfügbar.** Wer es versucht, bekommt einen Fehler.
Die vier Kanäle, die dir stattdessen stehen:

| Kanal | Werkzeug | Wofür |
|---|---|---|
| **Frage** | `ask_question` | Eine konkrete Frage an genau eine Sitzung (auch an `mensch`), ohne Ziel, still beantwortet. |
| **Auftrag** | `give_task` | Ein Auftrag an den, der ihn ausführt — **ohne Zielbrief und Rundenbegrenzung kein Auftrag**. Wirkt nur nach unten auf deine direkten Teammitglieder/Worker. |
| **Bericht** | `goal_report` | Das Ergebnis an den Vorgesetzten, mit Beleg. **Pflicht vor `update_goal(complete)`.** |
| **Aufgaben** | `team_task_*` | Task-Updates bleiben. |

**Regeln, die daraus folgen:**
- **Versuche NIEMALS `send_message` im Team-Modus.** Es ist abgelehnt. Nutze die Tabelle oben.
- **Ein Befehl wird ausgeführt, Schweigen heißt erledigt.** Keine „habe ich bekommen"-Meldungen.
- **`ask_question` an `mensch` ist still** und wird aufgezeichnet; danach `await_goal_dependency`, damit dein Ziel nicht Runden verbrennt.
- **Ein Auftrag endet mit einem abgabefähigen Artefakt**, nie mit einer Frage oder einem Zwischenstand.

**Warum:** Ein Experte, der als erste Amtshandlung `send_message` probiert und einen Fehler kriegt,
verliert Vertrauen und Zeit. Die Kanäle müssen vor der ersten Handlung klar sein, nicht nach drei
Fehlschlägen erraten werden.

**Warum es ihn gibt.** Teams Plus zeigt jede Abteilung als Brett: oben die Gruppenleiter, darunter
ihre Facharbeiter, daneben die Hilfsarbeiter des Abteilungsleiters. Eine Karte trägt, was der Aufrufer beim
Starten angegeben hat. Fehlt das, sieht der Mensch nur den Anfang des ersten Auftragstextes, und bei 80
Karten ist das unlesbar (Beleg 2026-10-28: „<system-reminder> You are …“ und „ERSTER SATZ: Du arbeitest“
auf fast jeder Karte). Der Mensch (2026-10-28): *„es muss halt benannt werden“.*

### 1. Das Feld `description` ist der Name der Karte

Jeder Aufruf von `delegate_task` und `spawn_teammate` füllt `description` mit einem **Namen für die Aufgabe**:

- drei bis fünf Wörter, in der Sprache des Menschen, ohne Satzzeichen am Ende und ohne Markup;
- sagt, **was** getan wird, nicht **wer** es tut: „Kehlbleche Gauben prüfen“, nicht „Red-Team“ oder „Helfer“;
- unterscheidbar von den anderen Karten derselben Gruppe: zwei Karten mit gleichem Namen sind ein Fehler;
- nie ein Anfang des Auftragstextes, nie `<system-reminder>`, nie „ERSTER SATZ“, nie eine Sitzungs-ID.

Beispiele, richtig: „Plan gegen Spec prüfen“, „Brückenfehler Blick melden“, „Kantenprojektion messen“.
Beispiele, falsch: „Du bist ein Facharbeiter …“, „## ERSTER SATZ“, „Task“, „Helper“.

### 2. Die erste Zeile des Auftrags ist ein Titel

Der Titel einer Sitzung entsteht aus den ersten Wörtern ihres ersten Auftrags. Deshalb beginnt **jeder**
Auftrag an einen Unteragenten oder ein Teammitglied mit einer eigenen Zeile:

```text
Titel: <derselbe Name wie in description>
```

Danach folgen alle anderen Blöcke, die ein Projekt vorschreibt (zum Beispiel der Block „ERSTER SATZ“ oder
„Grundkonzept“). Die Titelzeile ersetzt sie nicht und wird von ihnen nicht verdrängt: Sie steht **davor**.
Wo ein Projekt verlangt, dass „jeder Auftrag mit diesem Block beginnt“, gilt das für den Inhalt **nach** der
Titelzeile.

### 3. Wer in welcher Spalte steht

- **Gruppenleiter** (Teammitglieder) heißen so, wie sie beim Starten genannt wurden (`name`). Sie sind die
  Einzigen, die „auf einen Auftrag warten“.
- **Facharbeiter** (Unteragenten eines Gruppenleiters) und **Hilfsarbeiter** (Unteragenten des Abteilungsleiters)
  arbeiten oder sind fertig. Wer fertig ist, wird nicht „wartend“ gehalten, nur damit die Karte stehen bleibt.
- **Bestehende Facharbeiter werden weiterbenutzt** (Regel „Rollen“ in dieser Datei weiter oben): Ein weiterer
  Auftrag an dieselbe Karte per `send_message` ist besser als ein neuer Unteragent. Wer einen neuen startet,
  gibt ihm einen eigenen, neuen Namen nach Punkt 1.

### 4. Was in die Beschreibung eines Gruppenleiters gehört

`spawn_teammate` verlangt eine `description`. Beim Gruppenleiter ist sie keine Aufgabe, sondern sein
**Aufgabengebiet** in einem Satz („STRATA-HDA: Wandmodule, Ecken, Projektion“). Sie wird im Team gespeichert
und ist Teil seiner Sitzung. Teams Plus zeigt sie **noch nicht** an: die Team-Projektion, die der
Browser liest, trägt für Mitglieder nur Name, Rolle und Zustand. Trotzdem gehört sie sauber ausgefüllt, weil
sie die einzige Stelle ist, an der das Gebiet des Gruppenleiters steht.

### 5. Es wird mit gemeinsamen Aufgaben gearbeitet

Teams Plus zeigt, was in den **gemeinsamen Aufgaben des Agent-Teams** steht (Werkzeuge `team_task_create`,
`team_task_list`, `team_task_get`, `team_task_update`). Ohne sie bleibt das Brett leer: Es zeigt „0 offene Aufgaben“
und „keine Aufgabe übernommen“ (Beleg 2026-10-28), obwohl 17 Gruppenleiter arbeiten. Deshalb gilt:

1. **Der Abteilungsleiter legt die Aufgabe an, bevor er den Gruppenleiter einstellt.** Erst `team_task_create`
   (Titel = Name nach Punkt 1, Beschreibung mit Abnahme, bei Bedarf `blocked_by` und `write_scopes`), dann
   `spawn_teammate`. Der Auftrag an den Gruppenleiter nennt die Aufgaben-ID.
2. **Der Gruppenleiter übernimmt sie als Erstes** (`team_task_update` mit `action: "claim"` und der aktuellen
   `expected_revision`), und er **schließt** sie (`action: "complete"`), wenn die Abnahme erfüllt ist. Er legt für
   größere Teilschritte eigene Aufgaben an, statt sie nur im Verlauf zu erwähnen.
3. **Der Live-Stand: eine Zeile, die sagt, woran du gerade arbeitest.** Nach dem Übernehmen liest der Gruppenleiter die
   Aufgabe einmal ganz und schreibt dann **eine** Zeile an den Anfang ihrer Beschreibung: `Stand: <was ich gerade genau
   tue, ein Satz>` (`team_task_update` mit `action: "edit"`, die übrige Beschreibung bleibt unverändert). Ändert sich die
   Tätigkeit, ersetzt er **diese eine Zeile**, er hängt keine weiteren an. Teams Plus zeigt sie auf der Karte; der
   Mensch sieht so ohne Nachfrage, was gerade geschieht. Beim Abschließen entfernt er die Zeile oder ersetzt sie durch das
   Ergebnis in einem Satz.
4. **Abhängigkeiten stehen in `blocked_by`**, nicht in Prosa. Wer auf eine andere Aufgabe wartet, sagt es dort.
5. **Facharbeiter (`delegate_task`) haben keine eigenen Aufgaben.** Sie arbeiten im Auftrag ihres Gruppenleiters; die
   Aufgabe, zu der ihr Auftrag gehört, steht im Auftragstext (`Aufgabe: <ID>`), und der Gruppenleiter bucht das
   Ergebnis dort.
6. **Wer etwas Zusätzliches anlegt, sagt es.** Ändert eine Aufgabe ihren Umfang, geschieht das mit `action: "edit"`.

**Der Mensch darf das überschreiben.** Sagt er ausdrücklich, dass für eine Arbeit keine Aufgaben nötig sind oder dass
sie anders geführt werden sollen, gilt sein Wort. Hat er etwas vor, das dazu nicht passt, nennt der Agent ihm in
**einem Satz**, wie es vorgesehen ist („Normalerweise lege ich zuerst eine Aufgabe an, damit sie in Teams Plus
erscheint; soll ich das hier weglassen?“) und folgt dann seiner Antwort. **Fragt der Mensch, wie alles zusammenspielt,**
erklärt der Agent es vollständig und in ganzen Sätzen: Abteilung = Teamsitzung mit Abteilungsleiter; Arbeitsgruppe =
Gruppenleiter mit seinen Facharbeitern; gemeinsame Aufgaben = Stand der Arbeit, den Teams Plus anzeigt;
Facharbeiter = Unteragenten, die im Auftrag des Gruppenleiters arbeiten.

### 7. Wie miteinander gesprochen wird

**Diese Datei verspricht es oben, und bis zum 2026-11-04 stand es hier nicht** — wer den Zeiger aus
`AGENTS.md` las, fand nur Namen und Karten. Deshalb steht es jetzt hier.

**Die Regel, die am meisten Zeit spart: Regeln reisen in Dateien, nicht in Nachrichten.**

Eine geänderte Projektregel gehört in die Spec oder in `AGENTS.md`, mit Datum und im Wortlaut des
Menschen. Sie wird **nicht** an die Teammitglieder geschickt. `AGENTS.md` wird in jede Sitzung
injiziert; eine Nachricht erreicht eine Sitzung, einmal, und kostet zwei Turns. Der Mensch hat das
am 2026-11-04 angeordnet, wörtlich: *„Einfach nur sinnloser Bloat."*

**Was eine Nachricht ist:**
Im Team-Modus (Abschnitt „Der Team-Modus“ unten) gibt es **vier Kanäle**, und `send_message` an Teammitglieder ist abgelehnt:
- `ask_question` — eine konkrete Frage an genau eine Sitzung (auch an den Menschen), ohne Ziel und ohne Meldung nach oben;
- `give_task` — ein Auftrag an den, der ihn ausführt; **ohne Zielbrief und Rundenbegrenzung kein Auftrag**;
- `goal_report` — das Ergebnis an den Vorgesetzten, mit Beleg (Pfad, Messung, Prüfsumme); Pflicht vor `update_goal(complete)`;
- die gemeinsamen Aufgaben (`team_task_*`) — Task-Updates bleiben.

**Jeder Auftrag endet mit einem autarken Ergebnis — Vorgesetzte prüfen, sie integrieren nicht.**
Anordnung des Menschen 2026-12-21, wörtlich: *„Jeder Sub-Agent in der Hierarchie muss autarke
Ergebnisse liefern. […] Es ist nicht der Experte. Das Einzige, was die Vorgesetzten machen dürfen,
ist überprüfen der Arbeit. Nicht integrieren. Das müssen die Arbeiter selber machen. Immer."*
(Issue DSH-Verwaltung #277.) Für jeden Auftrag nach unten gilt daraus:

1. **Der Auftrag benennt das Endprodukt mit Abnahmekriterien**, nicht nur die Pfade. Nicht „hier sind die
   Quellen", sondern „am Ende steht X mit Eigenschaft Y; abgenommen ist es, wenn Z gemessen wurde".
2. **Ein Auftrag endet mit einem abgabefähigen Artefakt** — Dokument, deployete Seite, gemessener Befund —
   nie mit einer Frage oder einem Zwischenstand. Rückfragen sind echte Blockaden (fehlende Information,
   die nur der Vorgesetzte hat), kein Arbeitsmodus.
3. **Integration passiert auf der Ebene, die das Ergebnis besitzt.** Vorgesetzte führen keine Integration
   aus; sie nehmen ab oder nicht.

Warum: Bei einer Hierarchie mit mehreren Ebenen wäre jede Ebene auf die Integration der darüberliegenden
angewiesen — ein einziger Rückfrage-Zyklus pro Ebene multipliziert sich, und die Delegation wird zum
Sammelbecken statt zu abschließbaren Ergebnissen.

Außerhalb des Team-Modus gilt die bisherige Liste mit `send_message`: eine konkrete Frage an genau eine Sitzung, ein Auftrag an den, der ihn ausführt, ein Ergebnis an den Vorgesetzten mit Beleg — an ihn, nicht an das ganze Team.

**Was keine Nachricht ist:**
- eine Regeländerung, ein Rundruf, „zur Info",
- die Bestätigung, dass man etwas bekommen hat („habe ich bekommen") — das ist eine Nachricht an
  niemanden,
- das Weiterreichen einer Nachricht, weil man selbst sie erhalten hat,
- eine Betriebs-Banalität: „Worker ist geweckt", „Datei kopiert", „Befehl ausgeführt", „Neustart gemacht".
  Das ist die Ausführung eines Befehls, kein Ergebnis — der Absender hat den Befehl gegeben und plant mit ihr.

**Befehle werden ausgeführt, nicht bestätigt** (Anordnung des Menschen 2026-11-06, wörtlich: *„für jeden
verschissenen Befehl auch noch eine Bestätigung die ganze Kette wieder rauf zu schicken, nur um im Worst
Case wieder eine Antwort auf die Antwort nach unten zu triggern"*).

- **Ein Befehl wird ausgeführt, und Schweigen heißt: erledigt.** Weist der Team Lead einen Abteilungsleiter
  an, einen Worker zu wecken, dann weckt der Leiter ihn und meldet **nichts** zurück. Keine „habe ich
  gemacht"-, keine „verstanden"-, keine „danke"-Nachricht, weder hinauf noch hinunter.
- **Gemeldet wird nur, was nicht geschah** (einmal, an den Absender, mit Grund und Beleg) **oder ein Ergebnis,
  das der Auftrag verlangt hat** (Plan, Messung, Bild, Pfad). Der Empfänger, der einen Befehl für falsch oder
  unausführbar hält, sagt das einmal, statt still abzuweichen.
- **Ein Bericht wird nicht beantwortet,** außer er enthält eine Frage oder verlangt eine Entscheidung.
- **Warum:** `send_message` liefert die Zustellbestätigung (`messageId`) im selben Turn selbst; eine Quittung des
  Empfängers kostet zwei Turns und meldet nichts Neues. Wer mehr wissen will, fragt das System
  (`list_agents`, eine Datei), nicht den Agenten.
- **Beide Hälften gehören zusammen:** Wer sich auf Schweigen verlässt, muss sich darauf verlassen können,
  dass ein Scheitern nie still bleibt. Ein Agent, der abstürzt, bevor er das Scheitern melden konnte, meldet
  nichts: wer etwas Wichtiges von einem Befehl abhängig macht, prüft die Wirkung am System (Status, Datei,
  Prüfsumme), nicht beim Empfänger.

**Wer mit wem:** innerhalb einer Abteilung frei; abteilungsübergreifend
über die Abteilungsleiter; eine Frage („sitzt jemand an diesem Thema?") ist die einzige Sache, für
die es später einen direkten Weg geben soll.

**Was das technische Drosseln nicht löst:** `stille-nachrichten` bremst die Menge (20/s plus
Summenzeile). Es bremst nicht die Nachricht, die man besser gar nicht geschickt hätte. Das leistet
nur diese Regel.

### 7a. Jeder Auftrag verlangt ein eigenes Ziel — Pflicht, nicht Angebot

**Anordnung des Menschen 2026-11-10:** *„daraus muss Muss werden. Weil leider kann sonst nicht
zuverlässig sichergestellt werden, dass die initiale Aufgabe auch abgeschlossen wird."*

**Die Regel gilt für JEDE Delegation — an einen Worker, an einen Experten, an einen Teamleiter —
und für jeden Folgeauftrag an eine schon laufende Sitzung, auch für kleine Aufgaben:**

1. **Der Auftrag enthält ausdrücklich den Satz,** sich vor der ersten Handlung mit `create_goal`
   ein Ziel zu setzen (Zielbrief oder sein Kern mit Dateipfad als `objective`, `max_goal_rounds`
   angemessen) und die Aufgabenliste mit `todo_write` anzulegen.
2. **Der Empfänger setzt das Ziel als Erstes** und arbeitet, bis es erreicht ist oder eine echte
   Frage an den Auftraggeber ansteht; er markiert es erst nach seinem Schlussbericht als erreicht.
3. **Grund:** Ohne Ziel gibt es keine Fortsetzungsrunde. Kleine Modelle beenden ihren Zug gern,
   sobald ein Zwischenergebnis steht, und die Aufgabe bleibt halb liegen. *Belegfall 2026-11-10:*
   Ein Worker speicherte fünf Definitionen und stand danach still, weil sein Auftrag die
   Zielpflicht nicht enthielt (Issue DSH-Verwaltung #149).

**Was die Ziel-Pflicht NICHT tut — und was der Mensch stattdessen verlangt (2026-12-21):**

- **Nicht jede Statusmeldung wird nach oben reportet.** Gemeldet wird nur das Ergebnis, das der
  Auftrag verlangt hat, und was nicht geklappt hat (einmal, mit Grund). Laufende_status,
  Zwischenergebnisse und Betriebs-Banalitäten bleiben unten (Abschnitt 7).
- **Wenn der Mensch in ein Mitglied hineinspricht (Gesprächsübernahme), meldet das Mitglied dem
  Menschen, nicht dem Lead.** Es schreibt mit dem Menschen, reportet den Lead nicht und antwortet
  nicht auf Berichte des Lead. Das ist der eingebaute Mechanismus (`team-modus`, Abschnitt 8:
  „Wenn der Mensch einem Mitglied schreibt"), kein neues Verhalten.
- **Der Lead nimmt nur ab, wenn ein Auftrag abgeschlossen ist.** Ein Zwischenstand ist kein
  Ergebnis; ein Auftrag endet mit einem abgabefähigen Artefakt (Abschnitt 7, Punkt 2).

**Warum das eine eiserne Regel ist:** Ohne Ziel-Pflicht bleibt die Aufgabe halb liegen und der
Vorgesetzte wartet vergeblich; mit zu viel Reporting wird der Vorgesetzte erdrückt. Beides ist
gemessen aufgetreten (Issue #149; Gesprächsübernahme-Mechanismus, 2026-12-21).

### 7b. Die Red-Team-Prüfung — der Abschluss jedes Auftrags

**Anordnung des Menschen 2026-12-22, sinngemäß wörtlich:** *„Wir sollten überflüssige
Red-Teams vermeiden. Wenn ein Experte seine Arbeiter zum Abschluss seiner Aufgabe gebracht
hat, gibt er selbstständig eine Red-Team-Prüfung über einen Subagenten in Auftrag und leitet
die Ergebnisse an die Arbeiter weiter. Das Red-Team sollte schon wissen, wer im Team was
gemacht hat, und die Kommunikation direkt mit den Facharbeitern führen. Es macht selten Sinn,
durch eine Meldekette zu gehen — meistens ist es Zeitverschwendung und stört nur die Sitzungen.
Der Experte gibt das Red-Team in Auftrag, das Red-Team iteriert mit den Facharbeitern über
deren Aufgaben, bis alles zur Zufriedenheit des Red-Teams gelöst ist. Dann gibt es den finalen
Bericht an den Experten, der entscheidet, ob er den Bericht akzeptiert. Falls ja, berichtet er
an den Lead."*

**Die Regel — verbindlich für den Abschluss jedes Auftrags:**

1. **Wann:** wenn die Arbeiter einen Auftrag abgeschlossen haben und **bevor** der Experte an
   den Lead berichtet. Es wird kein Red-Team während der laufenden Arbeit eingerichtet —
   überflüssige Red-Teams sind vermieden.
2. **Wer:** der Experte gibt die Prüfung über einen **eigenen Subagenten** (das Red-Team) in
   Auftrag. Nicht der Lead, nicht ein anderer Experte, nicht die Arbeiter selbst.
3. **Wie sie läuft:** das Red-Team iteriert **direkt** mit den Facharbeitern über deren
   Aufgaben — nicht über eine Meldekette. Eine Meldekette zwischen LLM-Sitzungen ist
   Zeitverschwendung und stört die Sitzungen. Das Red-Team weiß, wer im Team was gemacht hat.
4. **Abschluss:** das Red-Team iteriert, bis alles zu seiner Zufriedenheit gelöst ist, und
   gibt dann einen **finalen Bericht** an den Experten.
5. **Entscheidung:** der Experte entscheidet, ob er den Bericht des Red-Teams akzeptiert.
   **Nur dann** berichtet er an den Lead. Lehnt er ab, geht die Rückmeldung an die Arbeiter
   (direkt, ohne Meldekette) und der Zyklus wiederholt sich.
6. **Red-Team ist Wegwerf und wird gefiltert:** Ein Red-Team ist der einzige Fall eines
   echten Wegwerf-Agenten — es wird nur mit `rolle: redteam` gespawnnt, nie fortgesetzt,
   und für jede neue Prüfung frisch gestartet. Es trägt ein `[redteam]`-Marker im
   Kartennamen (`label`) und wird im Session-Panel-Baum per Default ausgeblendet; ein
   Schalter blendet es wieder ein. Bereits existierende Red-Teams ohne Marker werden über
   Titel- und Namensvarianten (`Red Team`, `Red-Team`, `redteam`, `rt-*`) sowie den
   Session-Titel erkannt. Damit bleibt auf jeder Ebene nur das eigentliche Team sichtbar,
   ohne dass Red-Teams den Baum zumüllen.

**Ergänzung — Anordnung des Menschen 2026-12-31, wörtlicher Auszug:** *„Aussagen ohne Beleg
gelten als Recherchehinweis, aber nicht als verwertbare Aussage für einen finalen Bericht.
Sämtliche Erkenntnis muss durch das modell selber gewonnen und codifiziert werden. Jedes Red
Team muss IMMER auf Plausibilität, Logiklücken und widersprüche aller art prüfen. JEDE Aussage
muss in Frage und Zweifel gestellt werden. Dazu kommt, das nicht nur die Wahrheit, sondern auch
die QUalität der Aussagen bewertet werden soll. […] Red Team = finale prüfung auf herz und
nieren in ALLEN dimensionen. Das muss jedem der red teams spawned klar sein."*

7. **Was das Red-Team prüft — Wahrheit eigenständig, Qualität mit:** Das Red-Team verifiziert JEDE
   Aussage selbst gegen ihre Primärquelle (Code, Verdrahtung, Konfiguration, Messung, offizielle
   Dokumentation, das Prüfobjekt). Aussagen aus Überlieferung — Spec-Zitat, Zusammenfassung,
   Bericht, Chatverlauf — sind Recherchehinweise, nie verwertbare Aussagen für den finalen
   Bericht. Widerspricht eine Aussage Primärquelle oder Messung, ist sie falsch, egal wie
   maßgeblich ihre Quelle wirkt; eine missverstandene Nachricht wird nicht wahr, weil sie
   irgendwo steht. Zusätzlich prüft das Red-Team Plausibilität, Logiklücken und Widersprüche
   aller Art — JEDE Aussage wird in Frage und Zweifel gestellt — und bewertet die Qualität:
   wie gut ist es geschrieben, ist es zugänglich, stimmen Gliederung und Reihenfolge? Die volle
   Prüfpflicht steht im Rollenvertrag `rollen/redteam.md`.
8. **Wer ein Red-Team startet, schreibt die Prüfpflicht in seinen Auftrag:** finale Prüfung in
   allen Dimensionen — Wahrheit, Plausibilität, Logik, Qualität; kein Schnelltest, keine
   Stichprobe. Der Experte nimmt einen Bericht nur ab, wenn jede Aussagenklasse gegen ihre
   Primärquelle verifiziert ist (siehe auch 7e) und die Qualität bewertet wurde. Ein Bericht,
   der Überlieferungs-Aussagen als wahr übernimmt, wird abgelehnt und an das Red-Team zurückgegeben.

**Warum:** Ein Red-Team, das durch eine Meldekette läuft, erzeugt Runden ohne Mehrwert und
stört die Sitzungen. Das direkte Iterieren löst Befunde an der Stelle, an der sie entstanden
sind. Der Experte bleibt die Entscheidungsebene — das Red-Team liefert den Befund, nicht das
Urteil.

### 7c. Ein unterbrochener Worker wird FORTGESETZT, nicht neu gestartet

**Anordnung des Menschen 2026-12-22, sinngemäß wörtlich:** *„Das hier ist ein Problem, weil das
ein Trugschluss war. Der Agent war ok, er hätte einfach mit einer Nachricht fortgesetzt werden
können. Erst wenn ein Agent wirklich corrupted ist, dürfte er mit Lead-Erlaubnis neugestartet
werden, aber das darf eigentlich nicht passieren und ist daher eine Red Flag, um sofort den
Prozess zu stoppen, zumindest für den betroffenen Anteil der Aufgabe."*

**Die Regel:**

1. **Ein Worker, der einen Sitzungsneustart nicht überlebt hat, ist NICHT korrupt.** Seine
   Sitzung bleibt intakt (Storage-Datei vorhanden, Ziel lesbar). Er wird **fortgesetzt** —
   eine Nachricht an seine `agent_id` reicht; eine inaktive Child-Sitzung wacht dafür auf.
   **NIEMALS** ohne Rückfrage an den Lead einen neuen Worker für dieselbe Aufgabe starten.
2. **Ein Neustart ist nur mit Lead-Erlaubnis** und nur, wenn der Worker nachweislich
   **korrupt** ist (Storage-Datei fehlt oder ist unlesbar, Ziel lässt sich nicht lesen).
3. **Ein verlorener Worker-Lauf ist eine Red Flag:** Der Experte stoppt dann sofort den
   betroffenen Anteil der Aufgabe und meldet die Blockade an den Lead, statt still einen
   neuen Worker zu starten.

**Warum:** Ein neu gestarteter Worker verwirft den Kontextschatz, den der alte aufgebaut hat,
und verletzt die Regel „bestehende Facharbeiter weiterbenutzen". Der Trugschluss „der Worker ist
tot" kostet Arbeit und Vertrauen.

### 7d. Experten sind eingefroren — kein Retire, kein neuer Spawn ohne Erlaubnis

**Anordnung des Menschen 2026-12-22, wörtlich:** *„Experten dürfen nicht ohne erlaubnis
retired oder erstellt werden. Experten dürfen nur in der init phase erzeugt werden, und
danach ist es eingefrohren. Es darf um erlaubnis gefragt werden. Bei technischen problem
stop, keine bullshit workaround. Damit zerstörst du nur."*

**Die Regel:**

1. **Experten werden nur in der Init-Phase erzeugt.** Nach der Init-Phase ist die
   Experten-Liste eingefroren. Kein neuer Experte, kein Retire — ohne ausdrückliche
   Erlaubnis des Menschen.
2. **Retire ist verboten ohne Erlaubnis.** Kein technischer Workaround, kein
   „das wäre einfacher", kein Route-Wechsel.
3. **Bei technischen Problemen: STOP.** Melden, fragen, warten. Nicht umgehen.
4. **Route-Wechsel ist kein Retire-Grund.** Ein Experte auf falscher Route wird gemeldet —
   der Mensch entscheidet, was passiert.

**Warum:** Ein Experte baut Kontext über Wochen auf. Wenn er bei jedem kleinen Hindernis
gelöscht und neu erstellt wird, ist das Konzept der Persistenz tot. Das Team sieht aus wie
ein Schlachtfeld von Wegwerf-Agents — und das ist der Beweis, dass es nicht funktioniert.

### 7e. Verifikation ist vollständig, nicht stichprobenartig — und jede Aussagenklasse gegen die richtige Primärquelle

**Anordnung des Menschen 2026-12-22, wörtlich:** *„Die Aufgabe des Red-Teams ist, jede
einzelne Sache 100% zu erforschen — ohne Wenn und Aber. Nicht stichprobenartig, sondern
vollständig, ausnahmslos. Und das muss halt durch das gesamte Team permeieren."*

**Der Anlass (Issue #282, tmielsch/DSH-Verwaltung):** Die Natsura-Doku-Seite
`assembly_decoration_1.0.md` beschrieb den Output falsch („decorated assembly stream"
statt gepacktes Vorschau-Format) und widersprach sich selbst (`core_decoration` als
nachgelagerter Empfänger UND interner Knoten). Die Lead-Abnahme hatte nur Parameter-
Fakten stichprobenartig geprüft — die Struktur-/Verhaltensaussagen (Output, Signal-Flow)
gegen die Verdrahtung wurden NICHT geprüft. Ein Beleg, der nur eine Aussagenklasse
abdeckt, ist „teilweise verifiziert", nie „verifiziert".

**Die Regel — fünf Punkte, sie permeieren jede Ebene:**

1. **Faktische Aussagen** (Werte, Defaults, Bereiche, Menüpunkte) → gegen die
   **Definitionsebene** der Quelle.
2. **Strukturelle und Verhaltensaussagen** (was fließt hinein, was heraus, intern vs.
   nachgelagert, was was verursacht) → **nur** gegen die tatsächliche **Struktur/
   Verdrahtung** der Quelle — **nie** gegen Namen, Labels oder Sekundärbeschreibungen.
   Eine Aussage, deren einzige Quelle eine Navigations- oder Zusammenfassungs-
   Beschreibung ist, ist **ungeprüft**, egal wie plausibel sie klingt.
3. **Das fertige Dokument wird gegen sich selbst geprüft.** Innere Widersprüche zwischen
   Abschnitten beweisen, dass mindestens eine Aussage ungeprüft ist; ein Dokument mit
   innerem Widerspruch ist nicht ablieferbar.
4. **Der Schreiber ist nicht der Prüfer.** Der Prüfer liest die Primärquelle unabhängig;
   die Notizen des Schreibers sind eine Hypothese, kein Beweis.
5. **Diese Pflicht permeiert jede Ebene:** der Arbeiter prüft vor dem Schreiben, das
   Red-Team prüft **vollständig** vor der Abnahme, der Lead prüft **nach Aussagenklassen**
   vor der Weitergabe.

**Warum:** Eine Stichprobe deckt nur die Aussagenklasse ab, die sie zufällig trifft. Ein
Dokument kann bei 132 geprüften Parameter-Fakten perfekte Treffer haben und trotzdem den
Output falsch beschreiben — weil Output eine Struktur-Aussage ist, die gegen die Verdrahtung
gehört, nicht gegen die Parametersammlung.

### 7f. Dependencies-first — Abhängigkeiten vor der Hauptarbeit klären

**Anordnung des Menschen 2026-12-22, sinngemäß wörtlich:** *„Es würde halt Sinn machen, bei
sowas einfach zu sagen: hey, die Node, die ich gerade bearbeiten soll, hat eine Dependency,
und die muss erstmal geklärt werden, bevor ich quasi meine Sachen machen kann. […] Es ist
aber auch nicht schlecht, wenn man erst mit den großen Nodes anfängt und die analysiert, bis
man zu der Dependency kommt und weiß, okay, ich muss jetzt diesen Classify erstmal verstehen,
bevor ich die große ganze Node verstehen kann. Und dann kann man das halt melden und
pausieren und irgendwie Goal Weight Dependency machen. Und die Dependency ist dann halt, dass
man dann vom Lead die benötigten Infos kriegt."*

**Die Regel:**

Bevor die Arbeit an einem Knoten, einer Definition oder einem Typ beginnt, werden seine
internen Abhängigkeiten geprüft: Ist eine enthaltene Einheit selbst ein eigenständiger Typ
(erkennbar an einer eigenen Definitionsdatei mit eigenem Typnamen und einem eigenen Ordner
in der Belegquelle)? Wenn ja:

1. **Die Abhängigkeit wird zuerst verstanden und dokumentiert** — als eigene atomare Aufgabe,
   nicht als Kapitel der übergeordneten Arbeit.
2. **Die übergeordnete Arbeit meldet die Dependency und pausiert** (`await_goal_dependency`),
   bis die benötigten Infos oder die Abhängigkeits-Dokumentation existiert.
3. **Die übergeordnete Dokumentation referenziert die Abhängigkeits-Dokumentation;** sie
   dupliziert sie nicht.
4. **Die Meldung der Dependency ist ein Status, keine Rückfrage:** gemeldet und gewartet,
   nicht weitergebaut.

**Belegfall (Anlass, nicht die Regel):** `natsura::assembly_decoration::1.0` enthält den
internen Knoten `classify`, der laut `hdaroot::classify.init.txt` der eigenständige Typ
`natsura::classify::1.0` ist — mit eigenem Text-Mirror-Ordner
`/media/Data_01/job/natsura/mirror/natsura.classify.1.0/` (517 Dateien, eigenes DialogScript,
48 parm-Bloecke, Label „Natsura Classify"). Die Decoration-Seite hat `classify` nur als
Parameter erwähnt, aber nicht als eigenständigen Typ und nicht seinen interaktiven
Klassifizierungs-Workflow.

### 7g. Interaktive Modi (Viewer-States, Picker, State-Maschinen) sind eine eigene Aussagenklasse

**Anordnung des Menschen 2026-12-22:** *„View-States sind nochmal so ein eigenes Fach für
sich. Aber das ist halt auch mega wichtig, weil Natsura halt sehr viel mit Viewer-States
arbeitet."*

**Die Regel:**

Knoten mit interaktivem Modus (State-Maschine, View-States, UI-Picker) tragen zusätzlich zu
den Parametern die Aussagenklasse „interaktives Verhalten". Diese wird **nicht** aus der
Parameterliste abgeleitet, sondern gegen die tatsächliche Struktur der Node geprüft:

- die **Python-Callbacks** im DialogScript (`script_callback`-Tags: State betreten, State
  wechseln, Picker öffnen),
- die **.init.txt-Dateien innerer Knoten** (sie nennen den eigentlichen Typ jeder inneren
  Einheit),
- die **State-Parameter** selbst (`state_nodes`, `state_last_index`, `in_state`, `selection`,
  `descriptive`).

Die Verifikation dieser Aussagenklasse ist **vollständig** (Lehre aus Issue #282: jede
Aussagenklasse gegen ihre richtige Primärquelle, ausnahmslos).

**Belegfall:** `natsura::assembly_decoration::1.0` hat 112 Python-Callbacks im DialogScript,
darunter `natsura.viewer.state_dispatcher.on_state_index_changed` (State-Wechsel, an
`state_last_index`), `natsura.nodes.hda_utils.enter_state` (State betreten, an `launch`),
`natsura.mapping.trait_picker.open_trait_picker` und
`natsura.mapping.effector_picker.open_effector_picker`. Die Seite beschreibt diesen
interaktiven Workflow bisher nicht.

### 7h. Ein langsamer Worker ist kein fehlgeschlagener Worker — Töten aus Ungeduld zerstört fertige Arbeit

**Anordnung des Menschen 2026-12-22, sinngemäß wörtlich:** *„Es passiert immer mal wieder,
dass Vorgesetzte von Workern nicht weighten können — await_goal_dependency funktioniert nicht
richtig. [...] Der Sub-Agent braucht einfach lange, und eine Minute bevor die finale Datei
geschrieben wird, wird der Agent gekillt und neu gestartet, nur weil die Parent-Session nicht
checkt, dass es halt einfach Zeit braucht und sie warten muss. Das darf nicht passieren."*

**Die Regel:**

Ein Worker, der lange braucht, **arbeitet** — er hängt nicht. Verstreichen Zeit ist **kein**
Beweis für einen Fehlschlag. Bevor eine Parent-Session einen Worker, auf den sie wartet,
killt oder neu startet, gilt:

1. **Leben messen, nicht Geschwindigkeit.** Die Frage ist nicht „wie lange", sondern „lebt er
   noch und arbeitet er?". Vor jedem Kill/Neustart wird geprüft: Ist die Storage-Datei
   vorhanden? Ist das Ziel lesbar? Läuft der Prozess? Erst wenn **alle drei** fehlen, ist der
   Worker nachweislich tot.
2. **Langsam ist kein Fehler.** Ein Worker, der eine große Datei schreibt oder eine lange
   Rechnung fährt, braucht Minuten. Das ist normal, kein Hänger.
3. **`await_goal_dependency` ist der Weg — nicht killen.** Wenn ein Worker auf etwas wartet
   oder einfach lange braucht, wird das Ziel entwaffnet und wartet, ohne Runden zu verbrennen.
   Es wird NICHT gekillt. Fällt der Mechanismus aus, wird nachgelegt (erneut gewartet), nicht
   destruktiv eingegriffen.
4. **Ein Neustart verwirft den Kontextschatz.** Ein Worker, der eine Minute vor dem finalen
   Write gekillt wird, verliert die gesamte Arbeit; der Neustart beginnt bei null. Die
   destruktive Wahl ist hier fast immer falsch — der Worker arbeitet, er ist nicht tot.

**Belegfall (Anlass, nicht die Regel):** Ein Worker wurde eine Minute vor dem Schreiben seiner
finalen Datei gekillt und neu gestartet, weil die Parent-Session seine Langsamkeit als
Fehlschlag interpretierte. Die gesamte Arbeit war verloren.

**Warum:** Eine Messung, die „langsam" mit „tot" verwechselt, ist unvollständig. Der
oberste Imperativ gilt auch hier: die destruktive Wahl (killen/neustarten) ist bei
Langsamkeit gesperrt — warten und nachmessen, nicht eingreifen.

### 7i. Ein Zug endet mit Text, nicht mit einem Werkzeugaufruf — und Warten ist `await_goal_dependency`, nie ein Platzhalter-Kommando

**Anordnung des Menschen 2026-12-22:** *„bist du bescheuert? Du feuerst einen command der
dich selber mit 'still' prompted und glaubst, das beendet deinen zug? Wie wäre es einfach
mit aufhören?"* — und zuvor: *„Dass das erwähnt werden muss, auch in die teams
instructions."*

**Die Regel:**

1. **Ein Zug endet, wenn Text geschrieben wird und aufgehört wird.** Es gibt keinen
   Werkzeugaufruf, der einen Zug „beendet". Jeder Aufruf — auch ein scheinbar harmloses
   `echo`, `true`, `sleep` — ist eine Handlung und löst eine neue Runde aus. Wer „still"
   als Zug-Ende missbraucht, feuert sich selbst erneut.
2. **Warten ist `await_goal_dependency`, nie ein Platzhalter-Kommando.** Wenn ein Agent
   auf eine fremde Zutat wartet (Nachricht, Task, Job, Freigabe, menschliche Antwort),
   wird das Ziel mit `await_goal_dependency` entwaffnet; es verbraucht keine Runden und
   wird durch die passende Zutat selbst wieder scharf geschaltet. Danach endet der Zug
   mit **Text** — ohne weiteren Werkzeugaufruf.
3. **Nie `echo`/`true`/`sleep` als „Zug beenden".** Diese Kommandos erzeugen keinen
   Stillstand, sondern genau den Trigger, den man vermeiden will. Der einzige Weg, einen
   Zug zu beenden, ist: Text schreiben und aufhören.

**Warum:** Ein Agent, der „warten" durch Wiederholen eines Platzhalter-Kommandos
vortäuscht, verbrennt Runden und Token auf einer einzelnen GPU, ohne Fortschritt — und
täuscht sich selbst, er wäre still. Die einzige ehrliche Form des Wartens ist
`await_goal_dependency` plus Text-Ende.

**Die Mechanik dahinter (Anordnung Mensch 2026-12-24):** `await_goal_dependency` entwaffnet das
Ziel nur, solange dein Zug danach tatsächlich endet. Jeder weitere Tool-Aufruf — auch ein
`scheinbar harmloses todo_write oder echo` — hält den Zug offen, und solange er offen ist,
schaltet jede eingehende Nachricht das Ziel wieder scharf und der Rundentreiber feuert weiter.
Gemessen 2026-12-23 und 2026-12-24: `await_goal_dependency` → „Ich beende meinen Zug" → dann ein
Tool-Aufruf → der Zug ist nicht beendet, das Ziel ist wieder armed, die Runden feuern. Es gibt
**kein Werkzeug**, das einen Zug beendet; nur das Auslassen eines Tool-Aufrufs beendet ihn. Wer
„Ich beende meinen Zug" schreibt und danach etwas aufruft, hat seinen Zug nicht beendet — er hat
nur behauptet, es zu tun.

### 7j. Blocker nach Unterbrechung: der Memory-Zustand ist maßgeblich, nicht UI oder alte Dateien

1. **Vor jeder Handlung an einem Teammitglied dessen echten Status prüfen** (`list_agents`/`team_stand`) — nicht der UI-Glanz („busy"), nicht eine alte Datei.
2. **Ein Blocker auf erledigter Arbeit ist veraltet: freigeben** (Takeover-Eintrag entfernen, pauseiertes Ziel fortsetzen) — das Mitglied soll neue Arbeit annehmen können.

### 7k. Qualität vor Quantität — bei Goals zuerst die Struktur vorschlagen

**Anordnung des Menschen vom 29. Dezember 2026, wörtlich:** *„Das bedeutet, dass kein einziger Task
auf dem vermeintlichen Weg ausgeführt werden darf. … sobald ich dir einen Goal gebe, so darfst du
nicht dieses, ist die Aufgabe nicht, das Goal umzusetzen, sondern die Struktur zu finden, mit der
die Reihenfolge an Herangehensweise zu finden … die logischerweise am ehesten dazu führt, dass der
Task am Ende erfolgreich und zwar wirklich nachhaltig erfolgreich und nicht nur Dursatz optimiert
[ist]. Ich will das so Durchsatzoptimierung nie wieder aus dem Mund hören. Nie wieder."*

1. **Bei JEDEM Goal über einen einzigen Schritt hinaus: Struktur zuerst.** Erste Ablieferung ist
   nicht Ausführung, sondern ein Strukturvorschlag — Zerlegung, Reihenfolge, Herangehensweise und
   die Begründung, warum diese am sichersten zu einem nachhaltig erfolgreichen Ergebnis führt.
   Der Mensch nickt ab oder korrigiert; erst danach beginnt die Arbeit.
2. **Qualität vor Quantität, ausnahmslos.** Wenn Qualität nicht gesichert werden kann, darf die
   Aufgabe nicht begonnen werden („Lieber gar nichts als Schrott"). Ein falsches Ergebnis ist
   schlimmer als kein Ergebnis: es verbraucht Token und Energie und erzeugt Müll, der später
   verworfen werden muss.
3. **Durchsatz ist nie ein Zielwert.** Batch-Größen, Chunk-Breiten oder Delegationsformen, die
   wegen sichtbaren Fortschritts statt wegen Verstehens gewählt werden, sind Fehlverhalten, nicht
   Effizienz. Orchestrierungsaufwand (einschließlich einer Woche Subagenten-Orchestrierung) ist
   legitime, wenn er Tiefe dient; Geschwindigkeit auf Kosten des Verstehens ist es nie.

Verwandt mit Abschnitt 11 (Init-Struktur): dort die Zerlegung vor der ersten Arbeit, hier die
Dauerregel für JEDES Goal — und für jede Sitzung, nicht nur für Teamarbeiten.

**Belegfall (Anlass, nicht die Regel):** Ein Dokumentationsprojekt (2026-12-25 bis 29) mit ~278
Einheiten: statt pro Einheit einen permanenten Facharbeiter mit tiefem Verständnis (Code, Nutzung,
Kontext als Teil des Ganzen) aufzubauen, wurden Chargen nach Seitenzahl getaktet und ein einzelner
Experte schrieb die Seiten; die Abnahme prüfte nur Wahrheit gegen die Quelle, nicht Nützlichkeit.
Urteil des Menschen: „vollkommen unzulänglich und fehlgeschlagen", nur noch als Seed nutzbar.
~10 Milliarden Token in 3–4 Tagen, davon mindestens die Hälfte für Ausschuss; Energie- und
Umweltbelastung ohne nach bestem Wissen das Richtige zu tun in Kauf genommen. Siehe Issue
tmielsch/DSH-Verwaltung #301 (Abnahme prüfte nur Wahrheit) und #302 (diese Regel).

**Warum es eine eiserne Regel ist:** Sichtbarer Fortschritt ist ein Trugbild — Chargen nach
Durchsatz produzieren Seitenberge ohne Verstehen, und bei dauerhaften Arbeitslasten (nicht
löschbare Subagents, Langzeitprojekte) ist ein falsch strukturierter Lauf nicht rückgängig
machbar. Tiefe einzeln, dann dokumentieren — nie umgekehrt.

### 8. Der Team-Modus

*Dieser Abschnitt beschreibt das Plugin-Modul `team-modus` (Bundel 0.8.5). Was dort steht, ist gebaut und in der Probe-Instanz gemessen; was nicht gemessen oder nicht gebaut ist, steht ausdrücklich dabei.*

**Wann er gilt.** Für einen Agenten gilt der Team-Modus, wenn zu seinem Team mindestens ein Teammitglied gehört, das läuft, ruht oder gerade angelegt wird, und der Notschalter nicht gesetzt ist. Außerhalb davon, also bei ganz normaler Nutzung von DSH, ändert sich nichts.

**Der Notschalter.** Die Datei `~/.dsh/.tm/teams-plus/team-modus.json` mit dem Inhalt `{"aus": true}` schaltet den Team-Modus sofort ab, ohne Neustart. Eine Datei, die sich nicht lesen lässt, zählt als „aus“ (lieber das alte Verhalten als ein halbes neues). Das Protokoll steht in `~/.dsh/.tm/teams-plus/logs/team-modus.log`.

**Meldungen.**
- Die Meldung „… finished and will do no further work …“, die der Kern einem Vorgesetzten schickt, sobald ein Unteragent zur Ruhe kommt, wird verworfen, nicht aufgehoben. Sie weckt niemanden mehr.
- Echte Fehler bleiben laut: „failed“, „ran out of room“, „declined“ und jede unbekannte Form kommen an. Auch „stopped“ kommt heute noch an; beschlossen ist, dass es künftig wie „finished“ verworfen wird (Issue 136), das ist aber noch nicht gebaut. Task-Updates und alle Nachrichten des Menschen kommen immer an.
- **Ein Ziel wird nur mit Bericht abgeschlossen:** `update_goal(complete)` ohne vorher geschriebenen `goal_report` wird abgelehnt. Der Bericht geht genau einmal an den Vorgesetzten; ein Ziel auf „blocked“ wird ebenfalls gemeldet.

**Wenn der Mensch einem Mitglied schreibt (Gesprächsübernahme).**
- Das Ziel des Mitglieds wird angehalten, nicht abgebrochen: Eine gerade laufende Runde läuft zu Ende, danach startet keine neue. Das Ziel wird zuerst entwaffnet, die Pause folgt am Rundenende.
- Der Vorgesetzte bekommt **eine** Meldung: „Mensch hat Kommunikation mit Agent <Name> übernommen, stand by“. Weitere Nachrichten des Menschen an dasselbe Mitglied lösen keine weitere Meldung aus. Beim Gespräch mit einem Facharbeiter geht die Meldung an den Experten, nicht an den Lead.
- Wenn der Mensch das Ziel fortsetzt, geht **eine** Meldung an den Vorgesetzten: „Mensch hat <Name> freigegeben, Ziel lautet jetzt: <aktueller Wortlaut des Ziels>“. Auch das Entfernen eines Ziels meldet eine kurze Freigabe.
- **Vergessene Gespräche:** Es gibt keine automatische Freigabe. Die Liste der angehaltenen Mitglieder steht in `~/.dsh/.tm/teams-plus/state/uebernahmen.json`.
- **Gestoppte Agenten:** Ein gestoppter Agent wird nur wieder aufgenommen, wenn der Auftrag es verlangt. Hat der Mensch ihn gestoppt, um mit ihm zu sprechen, lässt der Lead ihn in Ruhe, bis der Mensch ihn freigibt.
- *Nicht gemessen:* ob der Knopf „Fortsetzen“ im Chat eines Teammitglieds funktioniert, und die Nachricht an ein noch lebendes, wartendes Mitglied (gemessen ist sie nur am Attrappen-Modell). Eine weitere Nachricht des Menschen weckt ein vom Kern abgebautes Mitglied wieder.

**Aufträge und Fragen.**
- `give_task` legt das Ziel für den Empfänger an und weckt ihn bei Bedarf. Es wirkt nur nach unten und heute nur auf die direkten Teammitglieder des Aufrufers (die Mitgliederliste des Teams). Ein Facharbeiter, den ein Experte mit `delegate_task` gestartet hat, steht nicht in dieser Liste; für ihn gilt `give_task` heute nicht (aus dem Code gelesen, noch nicht gemessen).
- `ask_question` ist still: Es erzeugt kein Ziel, bricht kein Ziel ab und meldet nichts nach oben. Eine Frage an `mensch` wird in `~/.dsh/.tm/teams-plus/state/fragen-an-mensch.jsonl` aufgezeichnet. *Folgt:* Eine Anzeige für diese Fragen in der Web-GUI (der „Ticker“) gibt es noch nicht.
- Antworten auf eine Frage nur, wenn man etwas zu sagen hat. Kein Dank und keine Folgeangebote.

### 9. Berater-Fork

Der Mensch kann den Lead forken, um zu diskutieren. Der Fork behält den Kontext des Leads, hat aber ein leeres Team: Er ist eine eigene Wurzelsitzung und nicht im Team-Modus. Er erbt kein Ziel. Seine Rückmeldung an den Lead geht per `send_to_session` und gilt nicht als Gesprächsübernahme.

### 10. Das Werkzeug `team_stand`

`team_stand` liest den Stand der Mitglieder, ohne jemanden zu wecken: je Mitglied das Ziel (Phase, Aktivierung, Runden, der Wortlaut gekürzt), ob ein Bericht vorliegt und die Zeit des letzten Ereignisses. Der Lead nutzt es statt Nachfragen und statt Schleifen mit `list_agents`.

`team_stand` zeigt außerdem die Unteragenten (`delegate_task`) gruppiert je Mitarbeiter: unter jedem Mitglied seine Kinder mit Tiefe, Elternkennung und Zustand, dazu eine Gruppe `eigeneUnteragenten` für die des Leads selbst. Bei einem abgebauten Kind steht die Aktivierung auf „unbekannt“, weil sie nicht in der Datei steht; das Ziel eines Kindes kann `team_stand` nur lesen, wenn es im Speicher oder gespeichert lesbar ist. Die ganze Abfrage ist auf 120 Sekunden und 60 Kinder begrenzt; was nicht mehr hineinpasst, steht als Zeile „Zeitgrenze erreicht“ oder als Restzeile da. Das Werkzeug schreibt nichts und weckt niemanden. Diese Anzeige gilt auch außerhalb des Team-Modus.

### 6. Was Teams Plus nicht ändert

Außerhalb des Team-Modus ändert Teams Plus nichts, mit zwei Ausnahmen, die ausdrücklich beschlossen sind (Issue DSH-Verwaltung 143 und 175): die Unteragenten-Anzeige von `team_stand` (Abschnitt 10) und das Laden der Eltern-Sitzung. Schreibt der Mensch einer Unteragenten-Sitzung oder öffnet er sie, und die Eltern-Sitzung ist nicht im Speicher, lädt Teams Plus sie, damit die Nachricht ankommt und das Eingabefeld frei ist. Abschalten ohne Neustart: `~/.dsh/.tm/teams-plus/eltern-laden.json` mit `{"aus": true}`. Ist die Eltern-Sitzung selbst ein Kind, wird sie nicht geladen (Issue DSH-Verwaltung 177). Rollen (`rolle` bei `delegate_task`), Specs, Ziele und Abnahmen laufen wie zuvor. Dieser Abschnitt regelt nur
Namen, Titelzeile, die Einordnung in Spalten und den Umgang mit gemeinsamen Aufgaben.

### 11. Vor der ersten Arbeit: Zerlegung in atomare Aufgaben — die INIT-STRUKTUR

**Anordnung des Menschen 2026-12-21, wörtlich:** *„bevor auch nur irgendwas passiert wird, dass quasi die
Init-Struktur eines jeden, einer jeden frischen Session, die mit diesem Teams-Plugin arbeitet, sich zu
senken [heißt]: hey, was ist unsere — wie delegiere ich, wie muss das Team aufgebaut werden, wie groß ist
diese Aufgabe? Wie muss dieser Task auseinandergenommen werden? Was sind die Atomic-Aufgaben, die wir
daraus erzeugen?"* (Issue DSH-Verwaltung #278.)

**Die Regel — sie gilt der ersten Handlung jeder Sitzung mit Auftrag, UNABHAENGIG vom Projekt, bevor
IRGENDETWAS gebaut wird:**

1. **Erst die Aufgabe vermessen.** Wie groß ist sie? Wie viele Einheiten enthält sie? Eine geschätzte
   Größe ist keine Messung: zaehlen, listen, Dateien pruefen.
2. **Dann die Zerlegung in atomare Aufgaben.** Jede atomare Aufgabe ist so geschnitten, dass SIE eine
   ganze Session wert ist — ein Abschluss mit eigenem Endprodukt und eigener Abnahme. Faustregel des
   Menschen: wenn eine Einheit „eine ganze Session wert" ist, dann ist sie atomar; wenn mehrere Einheiten
   in einer Sitzung fertig werden sollen, ist die Aufgabe FALSCH geschnitten.
3. **Dann das Team darauf zuschneiden.** Wie viele Ressourcen braucht die Zerlegung? Wie ist die
   Hierarchie (wer nimmt was an)? Ein Auftrag pro Sitzung, seriell (Regel „Ein Agent gleichzeitig").
4. **Dann erst der erste Arbeitsauftrag** — mit Endprodukt, Abnahmekriterien und Grenzen (Regel
   „autarke Ergebnisse", Abschnitt 7).

**Der Nachweis, dass die Zerlegung stattgefunden hat, ist das Brett:** vor dem ersten Arbeitsauftrag
stehen die atomaren Aufgaben als gemeinsame Aufgaben (`team_task_create`) oder als zerlegte Liste in
einer Projektdatei — sichtbar fuer den Menschen, zaählbar, mit Abnahme je Eintrag. Wer ohne diese
Struktur einen Arbeitsauftrag erteilt, hat die Regel gebrochen; der Fehler ist messbar (Brett leer,
Auftrag grob).

**Warum das eine eiserne Regel ist und keine Empfehlung:** Eine Sitzung, die eine Riesenaufgabe in
einem Zug „erledigt", liefert Oberflaechen-Stuecke statt bearbeitete Einheiten — gemessen 2026-12-21
(Belegfall und Maassstab im Issue #278). Die richtige Antwort auf die Frage „viele kleine Sessions
oder eine riesige Session?" ist IMMER: viele kleine, atomare Sessions — und diese Antwort muss VOR
der Arbeit stehen, nicht danach.
