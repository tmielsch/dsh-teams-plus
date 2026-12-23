/**
 * goal-await — ein Ziel wartet auf eine Zutat, statt Runden zu verbrennen
 * =======================================================================
 *
 * WAS DER MENSCH WOLLTE (Anordnung 2026-10-25)
 * "Wenn einem Agent die Hände gebunden sind, sollte der die Möglichkeit haben,
 * das dem Goal-Tool zu melden und dann anzugeben, auf was er wartet, und dann,
 * dass das Goal-Tool checken kann, sobald es gekommen ist. […] Besser wäre es,
 * wenn das Goal-Tool automatisch verstehen würde, hey, der hat gerade das
 * bekommen, auf das er gewartet hat. […] Das Ziel dieser Goal-Funktion ist ja
 * quasi eine pausierte Session wieder auf Kurs zu bringen und auch zwischendrin
 * immer wieder mal das Ziel eigentlich reinzubringen. Und das würde ich halt
 * gerne behalten."
 *
 * DAS PROBLEM, GEMESSEN AM QUELLTEXT (dsh 0.2.0, 2026-10-25)
 * `@deepseek-ai/dsh-goal-round-driver` schiebt die nächste Runde nach, sobald
 * ein Agent mit aktivem, scharfern Ziel `idle` wird (`readyToDrive` in
 * `dsh-goal-round-driver/lib/index.js`, Zeile 80: `status === "idle" &&
 * !competitingQueued`). Ein Agent, der auf eine fremde Zutat wartet — auf die
 * Nachricht eines Teammitglieds, auf einen Hintergrundjob, auf einen Speicherpfad
 * des Lead —, beendet seinen Zug also *und bekommt sofort die nächste Runde*.
 * Er sieht nichts Neues, beendet wieder, und das Ziel verbrennt Runden und
 * Kontingent, ohne voranzukommen. Genau das hat der Mensch beobachtet.
 *
 * WAS NICHT GEHT — und deshalb ein Patch statt einer Regel
 * Das Modell kann sein eigenes Ziel nicht anhalten: `update_goal` mit
 * `action: "pause"` verlangt in `dsh-tool-goal/lib/index.js` (`requireDirectHuman`,
 * Zeile 93) eine menschliche Nachricht im offenen Zug. Und ein von Hand
 * pausiertes Ziel fortzusetzen ist dem Modell ausdrücklich verwehrt:
 * "the model cannot resume a paused goal; the user must resume it"
 * (Zeile 383). Eine reine Anweisung an die Agenten reicht deshalb nicht.
 *
 * WAS DIESES MODUL TUT (ohne eine Zeile im Kern zu ersetzen)
 * Es nutzt zwei öffentliche Dienste, die genau die benötigte Lücke haben:
 *
 *   `ctx.goals.disarm(agent)` nimmt dem Ziel die Fortsetzungs-Vollmacht und
 *   lässt die Phase auf `active` stehen (`dsh-goal/lib/index.js`, Zeile 622:
 *   "Remove process-local continuation authority without changing durable goal
 *   phase or revision."). Der Rundentreiber sieht danach `activation !==
 *   "armed"` und schiebt nichts mehr nach.
 *
 *   `ctx.goals.resume(agent, ref)` setzt sie zurück — und erlaubt ausdrücklich
 *   ein *aktives*, nur entwaffnetes Ziel (`resume`, Zeile 686: zulässig sind
 *   `active`, `paused`, `blocked`; die Sperre "schon aktiv und scharf" greift
 *   nur, wenn `activation === "armed"` ist). Das ist derselbe Weg, den der Kern
 *   nach einem Sitzungs-Neustart selbst geht.
 *
 * Das Modul legt also ein Werkzeug `await_goal_dependency` an. Ruft ein Agent
 * es auf, wird sein Ziel entwaffnet und die Wartebedingung festgehalten. Kommt
 * die Zutat an — eine Nachricht im Posteingang, eine fertig gewordene
 * Team-Aufgabe —, wird das Ziel wieder scharf geschaltet, und der
 * Rundentreiber schiebt die nächste Runde nach. Der Agent muss nichts tun, sich
 * an nichts erinnern und keine Schleife fahren.
 *
 * WAS ALS "ZUTAT ANGEKOMMEN" GILT
 *   1. `agent/inbox/inserted` für diesen Agenten — aber nicht mehr jede
 *      Nachricht. Nennt der Aufruf den erwarteten Absender (`von`), weckt nur
 *      noch eine Nachricht VON DIESEM Absender; die Zielrunde selbst
 *      (`source.kind === "goal"`) weckt nie, sonst weckt sich das Modul
 *      gegenseitig auf. Ohne `von` bleibt es beim bisherigen Verhalten.
 *   2. `session/event` mit `team/task` und `task.status === "completed"` — eine
 *      fertige Aufgabe ist auch eine Zutat, ganz ohne Nachricht. Nur für
 *      Agenten, die zu DIESEM Team gehören (siehe (C) unten).
 *   3. Ablauf der Frist (`max_wait_seconds`, Vorgabe 900 s = 15 min). Dann wird
 *      ebenfalls wieder scharf geschaltet, mit einem Hinweis im Protokoll: ein
 *      vergessener Wartezustand darf ein Ziel nie dauerhaft stilllegen.
 *
 * WARUM VERENGEN (A) UND KEIN ZWEITER WECKER AUF `activity.wait` (B)
 * Das Warten selbst war richtig; falsch war der WECKRUF. Die erste Fassung ließ
 * jede Nachricht durch, ein Gruß eines Teammates weckte also ein Ziel, das auf
 * einen Messbericht wartete. Dagegen hilft genau eine Angabe: WER die Zutat
 * bringt (`von`). Ohne Angabe bleibt alles wie vorher — das ist die
 * Rückwärtsverträglichkeit, und sie hat einen eigenen Test.
 *
 * Der naheliegende zweite Wecker — `activity.wait(teamId, …)` aus
 * `dsh-experimental-agent-team` — ist ABSICHTLICH nicht gebaut, und der Grund
 * ist gemessen, nicht geschätzt. Das Journal ruft `activity.notify` bei JEDER
 * Transaktion (`index.js` um Zeile 1834: `this.journal = new TeamJournal(ctx,
 * (root) => { this.activity.notify(TeamId(root.id)); })`), und `mailbox.send`
 * schreibt `team/message/queued` als Transaktion (`mailbox.js` Zeile 124). Ein
 * `activity.wait` weckt damit auch bei JEDER Teammate-Nachricht — genau der
 * Fehler, den (A) behebt. (B) und (A) widersprechen sich für Teammitglieder;
 * gebaut ist stattdessen der genauere Weg (C).
 *
 * (C) DER AUFGABEN-WECKER — und seine zwei Grenzen
 * `team/task` ist ein typisiertes Sitzungs-Ereignis: `TeamJournal.appendAndFlush`
 * hängt es an die Session der Team-Wurzel (`journal.js` Zeile 53-59), und der
 * Kern verteilt jeden Sitzungs-Eintrag als `session/event` (`session.js` Zeile
 * 1468). Aufgabe fertig, Ereignis da. Dieses Modul hört darauf, gefiltert auf
 * `team/task` und `status === "completed"`; eine Aufgabe, die auf
 * `in_progress` geht, weckt NICHT — sonst wäre der Wecker wieder „alles
 * weckt", nur auf einem anderen Kanal.
 * WER geweckt wird, entscheidet die Mitgliedschaft, nicht die Sitzung des
 * Ereignisses: `membership(agent)` gegen die Team-Kennung aus dem Ereignis.
 * Damit wird auch ein WARTENDES TEAMMITGLIED geweckt, obwohl das Ereignis auf
 * der Sitzung der Team-Wurzel liegt — das ist der Fall, für den der Mensch den
 * Wecker wollte ("sobald der Task fertig ist, muss die Dependency gelöst
 * werden").
 * Zwei Grenzen, offen gesagt:
 *   - Ein Agent OHNE Team (ein gewöhnlicher Sub-Agent) wird so nie geweckt. Für
 *     ihn bleibt es bei der Nachricht — richtig, weil er kein Team hat, an dem
 *     sich etwas ändern könnte.
 *   - Der Wecker fragt NICHT, WELCHE Aufgabe fertig wurde. Jede fertige Aufgabe
 *     des eigenen Teams ist ein Anlass nachzusehen. Das ist Absicht: welcher
 *     Task die Zutat ist, weiß das Modul nicht — `waiting_for` ist Prosa für
 *     den Menschen, kein Filter. Ein Filter auf Task-Kennungen wäre eine zweite
 *     Angabe, die ein Modell falsch ausfüllen kann; die Rückfrage kostet eine
 *     Runde, eine falsch gefilterte Aufgabe kostet den ganzen Wartezustand.
 *
 * Selbstwecken ist ausgeschlossen: dieses Modul schreibt kein `team/task`, und
 * nach dem Wecken ist der Wartezustand gelöscht — ein zweites Ereignis findet
 * nichts mehr. Geweckt wird außerdem nur, wer TATSAECHLICH wartet (`zustaende`
 * führt nur wartende Agenten); ein laufendes Ziel, das nicht über
 * `await_goal_dependency` wartet, fasst ein Task-Ereignis nicht an.
 *
 * WARUM DIE FRIST WICHTIG IST
 * Ein Agent, der auf etwas wartet, das nie kommt, wäre sonst für immer still.
 * Der Mensch sagte dazu: "manchmal vergessen die das dann". Die Frist kehrt die
 * Wirkung um: im schlechtesten Fall arbeitet das Ziel weiter wie vorher, im
 * guten Fall wartet es ohne Kontingentverbrauch.
 *
 * (D) DER WECKRUF SELBST — zwei gemessene Fehler, repariert am 2026-11-03
 *
 * Der Horcher feuert seit 0.8.0 richtig (`grund=aufgabe`), aber das
 * Weiterschalten scheiterte. Protokoll vom 2026-11-03, 22:07:53:
 *
 *   wecken agent=session-e40fe6ab… ziel=goal-55cfd638… grund=aufgabe
 *          gewartet=43s scharf=false
 *          fehler=session append cannot reenter while another append is being published
 *
 * Fehler 1, der Kontext des Aufrufs: `session/event` wird SYNCHRON innerhalb
 * von `session.append` zugestellt, solange `entry.appending` gesetzt ist
 * (`dsh-session/lib/index.js`, `append`). Ein `resume` von dort aus schreibt
 * selbst ein Ereignis in dieselbe Sitzung — genau das verbietet `append` mit
 * dieser Meldung. Deshalb läuft `resume` nicht mehr im Horcher, sondern in
 * `schalteScharf`, das über `spaeter()` (ein `setImmediate`) in einen eigenen
 * Durchlauf gelegt wird. `setImmediate` und nicht `queueMicrotask`, weil beide
 * erst nach der Rückkehr von `append` laufen (der `finally`-Block löscht
 * `appending`), `setImmediate` aber zusätzlich garantiert außerhalb JEDES
 * synchronen Aufrufstapels liegt und nicht nur außerhalb dieses einen `append`.
 * Ein Wecken ist ein Einzelfall; die eine Event-Loop-Runde kostet nichts, und
 * die Zusage soll nicht davon abhängen, wer den Horcher sonst noch synchron
 * aufruft.
 *
 * Fehler 2, und der war schlimmer: `wecke()` löschte ZUERST den Wartezustand
 * samt Frist-Uhr und versuchte DANACH das Scharfschalten. Scheiterte das, war
 * der Zustand trotzdem weg — gemessen mit `get_goal`: phase `active`,
 * activation `disarmed`, keine Uhr. Das Ziel hing dauerhaft, und niemand konnte
 * es holen. Jetzt wird der Wartezustand erst gelöscht, nachdem das
 * Scharfschalten gelungen ist (oder das Ziel nicht mehr zu ihm passt — dann
 * gibt es nichts mehr zu wecken). Scheitert es, bleibt der Zustand stehen:
 * eine laufende Frist-Uhr bleibt unangetastet und holt den nächsten Anlauf,
 * und hat die Frist gerade selbst geweckt (dann ist keine Uhr mehr da), wird
 * eine Wiederholungs-Uhr gestellt (1 s, 2 s, 4 s … höchstens 60 s). Der
 * Fehlschlag ist sichtbar: die Protokollzeile behält `scharf=false fehler=…`
 * und bekommt `zustand=bleibt versuch=N` dazu.
 *
 * (E) DIE ANTWORT `wakes_on` — eine Liste, kein Einzelwert
 * Das Werkzeug entwaffnet das Ziel und stellt ALLE Wege zugleich scharf:
 * Nachricht, fertige Team-Aufgabe, Frist. Der alte Einzelwert `"message"`
 * konnte davon nur einen nennen und gab für die anderen beiden eine falsche
 * Auskunft — genau der Widerspruch zur Werkzeugbeschreibung, den der Mensch
 * gemeldet hat. Deshalb ist `wakes_on` jetzt eine Liste aus `"message"`,
 * `"task"` und `"timeout"`. `"task"` steht nur darin, wenn der Agent überhaupt
 * in einem Team ist, denn ohne Team kann ihn keine Aufgabe wecken; ein Objekt
 * `{ message: true, task: true, … }` wäre die zweite Möglichkeit gewesen, aber
 * die Liste ist kürzer, folgt der Reihenfolge der Werkzeugbeschreibung und
 * lässt sich um einen künftigen Weg verlängern, ohne das Schema zu ändern. Wer
 * nicht wartet (kein Agent, kein Ziel, Ziel nicht `active`), bekommt die leere
 * Liste: nichts ist entwaffnet, also weckt auch nichts.
 *
 * (F) PERSISTIERUNG UND WIEDERHERSTellung — Issue #4 (gemessen 2026-11-22)
 * Die erste Fassung hielt Wartezustaende NUR im Speicher. Zwei gemessene Luecken:
 *   1. Plugin-Neustart und Plugin-Reload: die `zustaende`-Map war weg, aber die
 *   Ziele blieben `active`+`disarmed` (der Rundentreiber disarmiert beim Laden
 *   JEDES Ziel, `dsh-goal-round-driver/lib/index.js` in der Nähe von Zeile 341:
 *   `for (const agent of ctx.agents.list()) disarm(stateFor(agent))`). Ohne Uhr,
 *   ohne Horcher-Eintrag blieb das Ziel hängen, bis Mensch oder `resume`.
 *   Protokollbeleg (anonymisiert, Issue #4):
 *     warten agent=<senior> ... von=<worker> frist=7200s
 *     uebernommen agent=<worker> ziel=<goal-id> laaeuft=false
 *   Der Senior wartete auf die Schlussmeldung des übernommenen (pausierten) Workers;
 *   die kam nie an — im Team-Modus verwirft `team-modus.mjs` (:243/:256) den Kern-
 *   satz „Background subagent … finished“, und der Senior saß schon vorher nur im
 *   Speicher. Nach einem Reload war nichts mehr da: kein Wartezustand, keine Frist,
 *   kein Weckpfad; das Ziel blieb `active`+`disarmed` liegen bis Mensch oder `resume`.
 *
 * ZWEI FEHLER, BEIDGEGANGEN:
 *   (F1) der Wartezustand war nicht persistent. Er liegt jetzt auf derselben
 *   Platte wie der übrige Datenordner von Teams Plus — `~/.dsh/.tm/teams-plus/
 *   state/goal-warten.json`, `DSH_HOME` respektiert (Muster aus team-modus).
 *   Beim Laden liest das Modul die Liste zurück und stellt für jeden lebenden
 *   Agenten die Uhr neu her: Restzeit, wenn die Frist noch läuft; ein sofortiger
 *   Anlauf mit `grund=wiederhergestellt`, wenn sie abgelaufen ist — der Sinn
 *   des Wartens ist ja, weiterzumachen. Kalte Sitzungen holt `agent/created`
 *   später ein. Zeilen, deren Frist abgelaufen ist und die einen Tag lang
 *   niemand geweckt hat, sind Altbestand und werden von der Platte entfernt.
 *   (F2) „your own subagent finishing“ aus der Werkzeugbeschreibung ist bisher
 *   nirgends verbunden. Das Kind fertig zu bekommen heißt im Kern `subagent/end`
 *   (`dsh-subagent/lib/index.js`, `observeRun` und `createActivationObserver.settle`),
 *   mit dem Kind als `info.id`. Der Posteingang kann das nicht liefern, wenn der
 *   Teamfilter den Kernsatz verwirft oder das settled-Eignis gar nicht ins Post-
 *   fach geschrieben wird. Jetzt hört goal-await direkt auf `subagent/end`, und
 *   zwar nur für einen Wartenden dessen `von` die Kind-Kennung ist — ohne `von`
 *   weckt weiter nichts (das war der Bug vom 2026-11-02).
 *
 *   Grenze, offen gesagt: Eine Nachricht, die VOR dem Modul-Laden zugestellt wurde,
 *   können wir nicht sehen. Dafür gibt es die Frist — sie ist nie kürzer als 5 s.
 *   Die Team-Übernahme (`team-modus` 1117–1125) blockiert das Rearm NUR für den
 *   übernommenen Agenten selbst, nie für einen Senior; der Mensch gibt die Freigabe
 *   durch resume, und die daraus folgende Meldung an den Vorgesetzten (Relay mit
 *   senderSessionId des Kinds, `baueQuelle`) ist eine Nachricht von `von` — ein
 *   Senior wartet also schon nach dem Aufweck des Workers richtig auf sie. Es bleibt
 *   in team-modus nichts zu ändern.
 *
 * SELBSTPRÜFUNG
 *   node --test test/goal-await.test.mjs
 *   (24 Fälle, davon sieben Gegenproben am Code: Absenderfilter, Teamfilter, Status-
 *   filter, die Verschiebung des Weiterschaltens, Übernahme-Tür, Kind-Wecker und
 *   Plattenfund. Die früher hier genannte Zeile `node ~/.dsh/
 *   patches/goal-await.mjs --test` war falsch: ein Selbsttest in dieser Datei hat
 *   nie existiert — der Verweis zeigte auf nichts.)
 * NACHSEHEN
 *   ~/.dsh/logs/goal-await.log
 * ZURÜCK
 *   den Eintrag `goal-await` in profiles/web/cordis.patch.yml entfernen und
 *   `dsh web` neu starten.
 */

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/** Die Kernpakete, die dieses Modul zur Laufzeit braucht (nie statisch importieren). */
const PAKET_WERKZEUGE = "@deepseek-ai/dsh-tools";

/** Name des Werkzeugs, das die Agenten aufrufen. */
export const WERKZEUG = "await_goal_dependency";

/** Vorgabe-Frist in Sekunden, wenn der Aufruf keine nennt. */
export const FRIST_VORGABE = 900;

/** Harte Obergrenze der Frist, damit niemand sein Ziel tagelang stilllegt. */
export const FRIST_MAX = 7200;

/** Obergrenze der Wartebedingung im Text (Schutz gegen riesige Prompts). */
const BEDINGUNG_MAX_ZEICHEN = 400;

/** Obergrenze der Absenderangabe (`von`): ein Name oder eine Sitzungs-Kennung. */
const ABSENDER_MAX_ZEICHEN = 200;

/**
 * Der Heim-Ordner von `dsh` — wie in `team-modus.mjs`, damit die Zustandsdateien
 * in demselben Ordner liegen wie der Rest des Pakets. Kopiert, weil goal-await
 * das Modul nicht importieren kann: ein Profil ohne Team-Modus muss dieses Modul
 * trotzdem laden können (Pfade werden hier nur gelesen). Die Leerstring-Falle
 * (`DSH_HOME=""`) ist in team-modus gemessen und hier nachgebaut. */
function dshHeim() {
	const gesetzt = process.env.DSH_HOME?.trim();
	return gesetzt === undefined || gesetzt === "" ? join(homedir(), ".dsh") : gesetzt;
}

/** Der Datenordner des Pakets (wie team-modus' `datenOrdner`). */
export function datenOrdner() {
	return join(dshHeim(), ".tm", "teams-plus");
}

/**
 * Die Liste der Wartezustände auf der Platte (Issue #4: sie überlebt
 * Plugin-Neustart und Profil-Reload).
 */
export const wachenPfad = () => join(datenOrdner(), "state", "goal-warten.json");

/** Ein abgelaufener Platten-Eintrag, der seit seinem Beginn keine Frist mehr hat und den niemand holte, ist nach einem Tag Altbestand und fällt der Platte weg. */
const PLALTENALTER_MS = 24 * 60 * 60 * 1000;

/** Die Übernahmelisten-Datei von team-modus; hier nur gelesen (Türsteher). */
export const uebernahmenPfad = () => join(datenOrdner(), "state", "uebernahmen.json");

/**
 * Die Übernahmen von team-modus, so wie sie auf der Platte stehen.
 *
 * Eintrag vorhanden heißt: Der Mensch redet selbst mit diesem Agenten und hält
 * dessen Ziel an oder gleich an. Solange das so ist, darf niemand anders — auch
 * nicht dieses Modul — sein Ziel wieder scharf schalten; team-modus behandelt ein
 * `resume` in dieser Lage als „vom Menschen freigegeben", und das soll eine
 * Entscheidung des Menschen bleiben. Fehlende Datei heißt „keine offenen
 * Übernahmen" — dieselbe Auslese wie in team-modus' eigenem Leser.
 */
export function leseUebernahmen(pfad = uebernahmenPfad()) {
	try {
		const roh = JSON.parse(readFileSync(pfad, "utf8"));
		return Array.isArray(roh) ? roh : [];
	} catch { return []; }
}

/** Ob für diesen Agenten eine offene Übernahme steht (Namensgleichkeit, nicht Präfix). */
export function istUebernommen(eintraege, agentId) {
	if (!Array.isArray(eintraege)) return false;
	return eintraege.some((eintrag) => String(eintrag?.id ?? "") === String(agentId));
}

/**
 * Ob ein Unteragent-Eignis diesen Wartenden weckt.
 *
 * Der Kern feuert `subagent/end` mit dem Kind in `info.id`; die Werkzeug-
 * beschreibung verspricht darin „your own subagent finishing". Angenommen wird
 * nur bei Absenderangabe (`von`): ohne `von` würde sonst jedes Kind eines
 * fremden Agenten wecken (der Horcher läuft im Profil-Kontext und bekommt die
 * Eignisse ungefragt), und genau das war der verworfene Wecker vom 2026-11-02.
 *
 * @param info - das Ereignisobjekt von `subagent/end` (Kernform).
 * @param von - der erwartete Absender des Wartezustands.
 * @returns true, wenn dieses Eignis den Wartezustand wecken darf.
 */
export function istKindWecker(info, von) {
	const gesuchte = typeof von === "string" ? von.trim().toLowerCase() : "";
	if (gesuchte.length === 0) return false;
	const id = typeof info?.id === "string" ? info.id : "";
	return id.length > 0 && id.toLowerCase() === gesuchte;
}

/** Ob ein Platten-Eintrag als Wartezustand wiederhergestellt werden kann. */
export function wacheZulaessig(eintrag) {
	if (eintrag === null || typeof eintrag !== "object") return false;
	return typeof eintrag.agentId === "string" && eintrag.agentId.length > 0
		&& typeof eintrag.zielId === "string" && eintrag.zielId.length > 0
		&& typeof eintrag.revision === "number" && Number.isInteger(eintrag.revision)
		&& typeof eintrag.bis === "number" && Number.isFinite(eintrag.bis);
}

/** Liest die Liste der Wartezustände; kaputte Einträge werden ausgefiltert. */
export function leseWachen(pfad = wachenPfad()) {
	try {
		const roh = JSON.parse(readFileSync(pfad, "utf8"));
		return Array.isArray(roh) ? roh.filter(wacheZulaessig) : [];
	} catch { return []; }
}

/**
 * Schreibt die Liste. Der fehlende Zugang verhindert keine Wartemaßnahme und
 * bricht keinen Agenten ab — dasselbe Beiwerk-Muster wie team-modus' Übernahmen-
 * schreiber (dort Zeilen 728–735, mit `mkdirSync` + `JSON.stringify(..., 1)`).
 */
export function schreibeWachen(liste, pfad = wachenPfad()) {
	try {
		mkdirSync(dirname(pfad), { recursive: true });
		writeFileSync(pfad, `${JSON.stringify(liste, null, 1)}\n`);
	} catch { /* Beiwerk */ }
}

/**
 * Die Basis-Ordner der dsh-Installation, in der Reihenfolge der Wahrscheinlichkeit.
 *
 * Der Weg hängt an der Installation, nicht an diesem Verzeichnis: die
 * Kernpakete wohnen NUR dort, und ein statischer Import aus `~/.dsh/patches/`
 * fände sie nicht (doppelte Modul-Instanzen brechen jeden Tool-Call, siehe
 * ~/.dsh/AGENTS.md).
 */
function kernBasis() {
	const basis = new Set();
	const fuegen = (pfad) => {
		if (typeof pfad !== "string" || pfad.length === 0) return;
		basis.add(pfad);
		const knoten = pfad.indexOf("/node_modules/");
		if (knoten >= 0) basis.add(pfad.slice(0, knoten + 1));
	};
	for (const argument of process.argv) fuegen(argument);
	fuegen(process.execPath);
	// Gemessen 2026-11-22, Issue #4: Node löst den Kernbaustein ab dem AUFRufen-
	// Modul auf, nicht nach dem Arbeitsordner. Eine Kopie des Moduls unter /tmp
	// (Gegenproben!) hat keine Modul-Kette nach oben und das Bare-Specifier
	// schlaeft. Der Test-Subprozess laeuft mit REPO als Arbeitsordner; von dort
	// fuehrt ueber den Symlink `node_modules/@deepseek-ai` (gitignored, fuer die
	// Tests angelegt) genau in dasselbe Installations-Netz. Reine Ladehilfe, kein
	// Geschaeft: der Host laeuft mit cwd=Profil und faellt wie bisher ab, wenn das
	// Paket nicht an derselben Stelle liegt.
	// Arbeitsordner: nur wenn ein Paket-Symlink dorthin zeigt, findet sich der
	// Kern (sonst weiter mit den folgenden Installations-Seelen).
	fuegen(join(process.cwd(), "node_modules", "@deepseek-ai"));
	basis.add("/opt/homebrew/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai");
	fuegen(join(homedir(), ".dsh", "lib", "node_modules", "@deepseek-ai"));
	fuegen("/usr/local/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai");
	fuegen("/usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai");
	return [...basis];
}

let werkzeugBaustein;

/** Lädt einen Kernbaustein über alle bekannten Ablageformen. */
async function ladeKern(paket) {
	const unterpfad = paket.replace("@deepseek-ai/", "");
	const kandidaten = [paket];
	for (const basis of kernBasis()) {
		kandidaten.push(join(basis, unterpfad, "lib", "index.js"));
		kandidaten.push(join(basis, "dsh", "node_modules", "@deepseek-ai", unterpfad, "lib", "index.js"));
	}
	for (const kandidat of kandidaten) {
		try {
			return await import(kandidat);
		} catch { /* nächster Kandidat */ }
	}
	return undefined;
}

/** Schreibt eine Zeile ins Protokoll; ein Protokollfehler darf nie den Aufruf brechen. */
export function protokoll(zeile) {
	try {
		const ordner = join(homedir(), ".dsh", "logs");
		mkdirSync(ordner, { recursive: true });
		appendFileSync(join(ordner, "goal-await.log"), `${new Date().toISOString()} ${zeile}\n`);
	} catch { /* Protokoll ist Beiwerk */ }
}

/**
 * Kürzt und normalisiert die Wartebedingung.
 *
 * @param wert - der rohe Text des Aufrufs.
 * @returns ein einzeiliger Text mit höchstens {@link BEDINGUNG_MAX_ZEICHEN} Zeichen.
 */
export function bedingungText(wert) {
	const roh = typeof wert === "string" ? wert : "";
	const einzeilig = roh.replace(/\s+/g, " ").trim();
	if (einzeilig.length <= BEDINGUNG_MAX_ZEICHEN) return einzeilig;
	return `${einzeilig.slice(0, BEDINGUNG_MAX_ZEICHEN - 1)}…`;
}

/**
 * Normalisiert die Absenderangabe `von`.
 *
 * Anders als die Wartebedingung wird sie NICHT in einen Satz verwandelt: sie
 * wird gegen `senderSessionId`, `senderId` und `senderName` verglichen, und
 * jede Umschreibung (Kürzen, Zeilenumbrüche) würde den Vergleich kaputtmachen,
 * der genau diese Zeichenkette sucht.
 *
 * @param wert - der rohe Wert des Aufrufs, darf fehlen oder unsinnig sein.
 * @returns der erwartete Absender; `""` bedeutet "kein Absender verlangt".
 */
export function absenderText(wert) {
	const roh = typeof wert === "string" ? wert : "";
	const einzeilig = roh.replace(/\s+/g, " ").trim();
	if (einzeilig.length <= ABSENDER_MAX_ZEICHEN) return einzeilig;
	return einzeilig.slice(0, ABSENDER_MAX_ZEICHEN);
}

/**
 * Rechnet die gewünschte Frist in Millisekunden und hält sie in den Grenzen.
 *
 * @param sekunden - Wert aus dem Aufruf, darf fehlen oder unsinnig sein.
 * @returns die Frist in Millisekunden, immer endlich und positiv.
 */
export function fristMs(sekunden) {
	const zahl = typeof sekunden === "number" && Number.isFinite(sekunden) ? sekunden : FRIST_VORGABE;
	const begrenzt = Math.min(Math.max(zahl, 5), FRIST_MAX);
	return Math.round(begrenzt * 1000);
}

/**
 * Wer eine Nachricht geschickt hat, soweit die Quelle es hergibt.
 *
 * Es gibt im Kern DREI Formen mit Absender (gemessen an den Typen in
 * `dsh-llm/lib/types/message.d.ts` und den erzeugenden Stellen):
 *   - `agent-message` (`send_message` an ein Kind, Fortsetzung): `senderSessionId`
 *   - `team-message` (Team-Mailbox): `senderId` (die Sitzung) und `senderName`
 *   - `subagent-settled` (Kind fertig): `senderSessionId` = das Kind
 * `send_to_session` aus diesem Paket schreibt `senderSessionId` ebenfalls.
 * Alles andere (Mensch, Systemhinweis, Snapshots) trägt keinen Absender — dann
 * gibt es nichts zu vergleichen, und die Nachricht zählt wie bisher.
 *
 * @param quelle - die `source` einer Nachricht.
 * @returns `{ kennung, name }`, sobald die Quelle einen Absender nennt, sonst undefined.
 */
function absenderVon(quelle) {
	if (quelle === undefined || quelle === null || typeof quelle !== "object") return undefined;
	const kennung = typeof quelle.senderSessionId === "string" && quelle.senderSessionId.length > 0
		? quelle.senderSessionId
		: typeof quelle.senderId === "string" && quelle.senderId.length > 0
			? quelle.senderId
			: undefined;
	const name = typeof quelle.senderName === "string" && quelle.senderName.length > 0
		? quelle.senderName
		: undefined;
	if (kennung === undefined && name === undefined) return undefined;
	return { kennung, name };
}

/**
 * Ob eine Nachricht von dem erwarteten Absender kommt.
 *
 * Die Regel ist absichtlich EINSEITIG: `von` nimmt etwas weg, es fügt nichts
 * hinzu. Ohne Angabe (`""`) zählt jede Nachricht wie vorher. Mit Angabe zählt
 * eine Nachricht, die einen FREMDEN Absender nennt und nicht zu `von` passt,
 * nicht mehr — sie weckt das Ziel nicht. Eine Nachricht OHNE Absender (der
 * Mensch, ein Systemhinweis) zählt weiterhin immer: der Mensch ist nicht die
 * Zutat, auf die man wartet, sondern der, der jederzeit dazwischenreden darf.
 *
 * Verglichen wird ohne Rücksicht auf Groß- und Kleinschreibung gegen die
 * Sitzungs-Kennung UND den Namen, weil ein Modell beides kennt: "bob" steht so
 * in der Mitgliederliste, "sess-…" im Protokoll.
 *
 * @param quelle - die `source` der eingefügten Nachricht.
 * @param von - der erwartete Absender (Name oder Sitzungs-Kennung), darf fehlen.
 * @returns true, wenn die Nachricht den Wartezustand beenden darf.
 */
function abgesendetVon(quelle, von) {
	const absender = absenderVon(quelle);
	if (absender === undefined) return true;
	const gesucht = typeof von === "string" ? von.trim().toLowerCase() : "";
	if (gesucht.length === 0) return true;
	return [absender.kennung, absender.name].some(
		(wert) => typeof wert === "string" && wert.trim().toLowerCase() === gesucht
	);
}

/**
 * Ob eine Nachricht als "die Zutat ist da" zählt.
 *
 * Die Zielrunde selbst zählt NICHT: sie wird vom Rundentreiber eingefügt, und
 * ein Wecken darauf wäre eine Schleife. Alles andere (Mensch, Elternteil,
 * Geschwister, Unteragent, Systemhinweis) zählt — außer es wurde ein Absender
 * erwartet und ein ANDERER schreibt (siehe {@link abgesendetVon}).
 *
 * @param nachricht - die eingefügte Nachricht.
 * @param von - optional: der erwartete Absender aus dem Wartezustand.
 * @returns true, wenn sie den Wartezustand beenden soll.
 */
export function istZutat(nachricht, von) {
	const quelle = nachricht?.source;
	// Nachrichten ohne source-Feld sind Systemnachrichten (Tool-Results,
	// Modell-Ausgaben) — sie wecken das Ziel NICHT. Nur explizit
	// adressierte Absender oder der Mensch (mit source-Feld) wecken.
	if (quelle === undefined || quelle === null) return false;
	if (quelle.kind === "goal") return false;
	if (!abgesendetVon(quelle, von)) return false;
	return true;
}

/**
 * Ob ein Sitzungs-Ereignis eine FERTIG GEWORDENE Team-Aufgabe meldet.
 *
 * Nur `completed` weckt. Eine Aufgabe, die angelegt (`pending`) oder in Arbeit
 * genommen wird (`in_progress`), ist keine Zutat, auf die jemand wartet; würde
 * sie wecken, wäre der Wecker wieder „jede Änderung weckt" — derselbe Fehler
 * wie beim Wecken auf jede Nachricht, nur auf dem Team-Kanal.
 *
 * Die Ereignisform ist gemessen: `TeamJournal.appendAndFlush(root, 'team/task',
 * { version: 2, teamId, task })` (`task-board.js` Zeile 53 und 197), und
 * `task` trägt den vollständigen Stand samt `status`.
 *
 * @param ereignis - der zweite Parameter von `session/event`.
 * @returns true, wenn das Ereignis ein Warteziel wecken darf.
 */
export function istAufgabenWecker(ereignis) {
	if (ereignis?.type !== "team/task") return false;
	if (ereignis.data?.task?.status !== "completed") return false;
	return true;
}

/**
 * Der Wartezustand eines Agenten, wie dieses Modul ihn führt.
 *
 * Felder sind bewusst flach und benannt — dieselben Namen stehen auf der Platte
 * (Modulkopf (F)); dort liegt eine Teilmenge davon. Bewusst NICHT gespeichert
 * wird die `uhr`: eine Uhr kann man nicht in einen anderen Prozess hinein
 * schreiben, was den Ablauf betrifft, ist `seit`/`bis`. Wer hier ein Feld dazu
 * nimmt, nimmt es mit auf die Plattenzeile (siehe {@link plattenZeile}).
 */
export function neuerZustand() {
	return {
		/** Ziel-Kennung und Revision, die entwaffnet wurde. */
		zielId: undefined,
		revision: undefined,
		/** Die Wartebedingung im Klartext, für Protokoll und Antwort. */
		bedingung: "",
		/** Der erwartete Absender (Name oder Sitzungs-Kennung); leer = jeder. */
		von: "",
		/** Wann der Wartezustand begann (ms seit Epoche). */
		seit: 0,
		/** Wann er spätestens endet (ms seit Epoche). */
		bis: 0,
		/** Wie oft das Weiterschalten schon gescheitert ist (für sichtbaren Rückzug). */
		versuche: 0,
		/** Die Frist-Uhr. */
		uhr: undefined
	};
}

export const name = "goal-await";

/** Cordis-Dienste, ohne die dieses Modul nichts tun kann. */
export const inject = ["tools", "goals", "agents", "systemPrompt"];

/**
 * Hängt das Modul in den Host.
 *
 * @param ctx - der Cordis-Kontext des Profils.
 * @param config - optionale Einstellungen aus der Patch-Datei.
 */
export function apply(ctx, config = {}) {
	const zustaende = new Map();
	const fristVorgabe = typeof config.maxWaitSeconds === "number" && Number.isFinite(config.maxWaitSeconds)
		? config.maxWaitSeconds
		: FRIST_VORGABE;

	/**
	 * Die Plattenform eines Wartezustands. Feldnamen sind wie in {@link wacheZulaessig}
	 * geordnet; `uhr` und `versuche` bleiben Prozess-Eigentum (eine Uhr lässt sich nicht
	 * speichern). Wer hier ein Feld dazu nimmt, muss es nach {@link wiederbelebe}
	 * zurückführen können — sonst wäre der Neuaufbau blind.
	 */
	function plattenZeile(agent, zustand) {
		return {
			agentId: agent.id,
			zielId: zustand.zielId,
			revision: zustand.revision,
			bedingung: zustand.bedingung,
			von: zustand.von,
			seit: zustand.seit,
			bis: zustand.bis
		};
	}

	/**
	 * Bringt einen Wartezustand vom Plattenfund zurück in den Speicher (Issue #4 (1)).
	 * `false`, wenn nichts zu tun war (Agent kalt oder noch nicht bekannt, Eintrag
	 * gehört einem schon wartenden). Frist läuft weiter: Restzeit; ein abgelaufener
	 * Anlauf sofort, weil der Wartende ja nur weiterarbeiten will. {@link syncPlatte}
	 * räumt die Platte bei diesem Versuch.
	 */
	function wiederbelebe(eintrag) {
		if (!wacheZulaessig(eintrag)) return false;
		const agentId = eintrag.agentId;
		for (const schon of zustaende.keys()) if (schon.id === agentId) return false;
		let agent;
		try {
			agent = ctx.agents.get(agentId);
		} catch {
			agent = undefined;
		}
		if (agent === undefined || agent.id !== agentId) return false;
		const zustand = zustandFuer(agent);
		zustand.zielId = eintrag.zielId;
		zustand.revision = eintrag.revision;
		zustand.bedingung = typeof eintrag.bedingung === "string" ? eintrag.bedingung : "";
		zustand.von = typeof eintrag.von === "string" ? eintrag.von : "";
		zustand.seit = Number.isFinite(eintrag.seit) ? eintrag.seit : Date.now();
		zustand.bis = eintrag.bis;
		zustand.versuche = 0;
		const rest = zustand.bis - Date.now();
		if (rest <= 0) {
			// Die Frist ist schon abgelaufen, bevor wir hier ankamen: sofortiger
			// Anlauf — der Sinn eines Wartens ist Weiterarbeiten, nicht Verstecken.
			// {@link schalteScharf} entscheidet danach (Ziel, Übernahme, Uhr).
			spaeter(() => schalteScharf(agent, zustand, "wiederhergestellt"));
		} else {
			stelleUhr(agent, zustand, rest, "frist");
		}
		protokoll(`wiederhergestellt agent=${agent.id} von=${zustand.von || "-"} rest=${Math.max(0, Math.round(rest / 1000))}s bedingung="${zustand.bedingung}"`);
		return true;
	}

	/**
	 * Schreibt die Liste aller Wartezustände auf die Platte (und zurück). Ein Lese- oder
	 * Schreibfehler bricht niemanden ab (Beiwerk-Muster wie team-modus), und der
	 * Wartende behält seine Uhr: er läuft ja weiter, nur die Platte könnte veraltet
	 * sein. Der Inhalt der Map ist maßgeblich; Einträge von noch nicht geladenen
	 * Sitzungen bleiben stehen (bis ihre Frist abgelaufen ist) — {@link wiederbelebe}
	 * holt sie ein, wenn die Sitzung anfährt.
	 */
	function syncPlatte() {
		try {
			const jetzt = Date.now();
			const offen = new Map();
			for (const [agent, zustand] of zustaende.entries()) {
				if (zustand.zielId === undefined) continue;
				const eintrag = plattenZeile(agent, zustand);
				offen.set(eintrag.agentId, eintrag);
			}
			for (const eintrag of leseWachen()) {
				if (offen.has(eintrag.agentId)) continue;
				// Noch nicht da: bleibt stehen und wird geweckt, wenn die Sitzung
				// wieder anfaehrt. Nur was keine Frist mehr hat und einen Tag lang
				// niemand holte, ist vergessener Altbestand und faellt der Platte weg.
				if (jetzt > eintrag.bis && jetzt > eintrag.seit + PLALTENALTER_MS) continue;
				offen.set(eintrag.agentId, eintrag);
			}
			schreibeWachen([...offen.values()]);
		} catch (fehler) {
			protokoll(`warn Plattensync: ${String(fehler?.message ?? fehler)}`);
		}
	}

	/** Zustand eines Agenten, notfalls frisch. */
	function zustandFuer(agent) {
		let zustand = zustaende.get(agent);
		if (zustand === undefined) {
			zustand = neuerZustand();
			zustaende.set(agent, zustand);
		}
		return zustand;
	}

	/** Nimmt einen laufenden Wartezustand aus dem Speicher und stoppt seine Uhr. */
	function beendeWarten(agent, grund) {
		const zustand = zustaende.get(agent);
		if (zustand === undefined || zustand.zielId === undefined) return undefined;
		if (zustand.uhr !== undefined) {
			clearTimeout(zustand.uhr);
			zustand.uhr = undefined;
		}
		const ergebnis = {
			zielId: zustand.zielId,
			revision: zustand.revision,
			bedingung: zustand.bedingung,
			von: zustand.von,
			gewartetSekunden: Math.max(0, Math.round((Date.now() - zustand.seit) / 1000)),
			grund
		};
		zustaende.delete(agent);
		syncPlatte();
		return ergebnis;
	}

	/**
	 * Legt eine Arbeit in einen eigenen Durchlauf.
	 *
	 * Zwingend für das Weiterschalten, siehe Modulkopf (D): `session/event` wird
	 * synchron innerhalb von `session.append` zugestellt, und ein `resume` von
	 * dort aus wirft "session append cannot reenter while another append is
	 * being published". `setImmediate` läuft erst, wenn `append` vollständig
	 * zurückgekehrt ist (der `finally`-Block hat `appending` dann gelöscht).
	 */
	function spaeter(arbeit) {
		setImmediate(arbeit);
	}

	/** Stellt die Uhr eines Wartezustands; eine bestehende Uhr wird vorher angehalten. */
	function stelleUhr(agent, zustand, ms, grund) {
		if (zustand.uhr !== undefined) clearTimeout(zustand.uhr);
		const uhr = setTimeout(() => {
			zustand.uhr = undefined;
			wecke(agent, grund);
		}, ms);
		if (typeof uhr?.unref === "function") uhr.unref();
		zustand.uhr = uhr;
	}

	/** Wartezeit bis zum nächsten Anlauf nach einem Fehlschlag: 1 s, 2 s, 4 s … höchstens 60 s. */
	function wiederholungMs(versuche) {
		return Math.min(1000 * 2 ** Math.max(0, versuche - 1), 60000);
	}

	/**
	 * Schaltet das Ziel eines Agenten wieder scharf.
	 *
	 * Der Wartezustand wird ERST gelöscht, wenn das Scharfschalten gelungen ist
	 * (oder das Ziel nicht mehr zu ihm passt). Scheitert es, bleibt er samt Uhr
	 * stehen — der gemessene Fehler vom 2026-11-03 war, dass der Zustand schon
	 * weg war, bevor der Fehler kam.
	 *
	 * @param agent - der wartende Agent.
	 * @param zustand - der Wartezustand, der geweckt werden soll.
	 * @param grund - warum der Wartezustand endet (für Protokoll und Antwort).
	 * @returns das Ergebnis für den Aufrufer; undefined, wenn es nichts mehr zu
	 * wecken gibt (ersetzt, abgebaut oder schon geweckt).
	 */
	function schalteScharf(agent, zustand, grund) {
		// Inzwischen ersetzt, abgebaut oder schon geweckt: nichts mehr zu tun.
		if (zustaende.get(agent) !== zustand) return undefined;
		const ergebnis = {
			zielId: zustand.zielId,
			revision: zustand.revision,
			bedingung: zustand.bedingung,
			von: zustand.von,
			gewartetSekunden: Math.max(0, Math.round((Date.now() - zustand.seit) / 1000)),
			grund
		};
		let scharf = false;
		let fehler;
		/** Was nach dem Anlauf geschehen soll: "scharf" (normal), "halten" (Entscheidung
		 * eines anderen), "abtreten" (Ziel ist weg oder fertig). */
		let weg = "scharf";
		try {
			const ziel = ctx.goals.get(agent);
			if (ziel === undefined || ziel.id !== ergebnis.zielId || ziel.revision !== ergebnis.revision) {
				// Das Ziel wurde zwischenzeitlich gelöscht oder durch ein neues ersetzt:
				// der Wartezustand gehört nicht mehr dazu und ist obsolet. Er geht weg,
				// ohne dass jemand das Ziel entwaffnet hätte. (Gemessen 2026-11-22, Issue #4.)
				weg = "abtreten";
			} else if (ziel.phase === "complete") {
				// Das Ziel ist fertig: es gibt nichts mehr zu wecken. Legt der Mensch ein
				// neues an, darf ein alter Wartezustand es nicht stören.
				weg = "abtreten";
			} else if (istUebernommen(leseUebernahmen(), agent.id)) {
				// Issue #4, dritter Punkt: Solange der Mensch das Gespräch selbst führt
				// (team-modus schreibt dazu seinen Eintrag in `state/uebernahmen.json`),
				// ist das Rearm seine Entscheidung — niemals unsere. Der Wartezustand bleibt
				// stehen und die Uhr läuft weiter; nach der Freigabe holt ihn entweder die
				// Frist ein oder die daraus folgende Nachricht an den Vorgesetzten (Relay-
				// Quelle mit `senderSessionId` des Kinds, team-modus `stelleZu`) weckt normal.
				weg = "halten";
			} else if (ziel.phase !== "active" && ziel.phase !== "paused" && ziel.phase !== "blocked") {
				// Unbekannte Phase: lieber nichts tun, als das Ziel eines anderen
				// durcheinanderzubringen. Der Wartende bleibt stehen; die Frist holt ihn ein.
				weg = "halten";
			} else if (ziel.activation === "armed") {
				scharf = true; // schon scharf: nichts zu tun, nur der Wartezustand darf weg.
			} else {
				// Der eine Kernweg, der ausdrücklich ALLE drei Phasen erlaubt (dsh-goal
				// lib/index.js :690: `resumable = ["active", "paused", "blocked"]`). Ein
				// pausiertes oder blockiertes Ziel nach einer Übernahme kann hier wieder
				// anlaufen, sobald die Übernahme weg ist — genau das verlangt Issue #4 (3).
				ctx.goals.resume(agent, { id: ziel.id, revision: ziel.revision });
				scharf = true;
			}
		} catch (error) {
			fehler = error instanceof Error ? error.message : String(error);
		}
		if (fehler !== undefined) {
			zustand.versuche += 1;
			let zusatz = "";
			// Eine laufende Frist-Uhr bleibt unangetastet: sie holt den nächsten
			// Anlauf. Nur wenn sie gerade selbst geweckt hat (die Frist ist damit
			// verbraucht), wird eine Wiederholungs-Uhr gestellt.
			if (zustand.uhr === undefined) {
				const ms = wiederholungMs(zustand.versuche);
				stelleUhr(agent, zustand, ms, "wiederholung");
				zusatz = ` naechster=${Math.round(ms / 1000)}s`;
			}
			protokoll(`wecken agent=${agent.id} grund=${grund} gewartet=${ergebnis.gewartetSekunden}s ziel=${ergebnis.zielId} scharf=false fehler=${fehler} zustand=bleibt versuch=${zustand.versuche}${zusatz} bedingung="${ergebnis.bedingung}"`);
			return { ...ergebnis, scharf: false, fehler };
		}
		if (weg === "halten") {
			// Übernahme offen oder unbekannte Phase: der Wartende bleibt stehen und wird
			// nach einer Minute noch einmal gefragt. Kein Fehler — nur eine Entscheidung,
			// die gerade dem Menschen gehört. Die Frist ist davon unberührt.
			if (zustand.uhr === undefined) stelleUhr(agent, zustand, 60_000, "uebernahme");
			protokoll(`ueberspringen agent=${agent.id} grund=${grund} gewartet=${ergebnis.gewartetSekunden}s ziel=${ergebnis.zielId} scharf=false uebernahme=offen zustand=bleibt bedingung="${ergebnis.bedingung}"`);
			return { ...ergebnis, scharf: false };
		}
		if (weg === "abtreten") {
			// Ziel ist weg oder fertig: nichts zu wecken und kein Grund mehr zu warten.
			beendeWarten(agent, grund);
			syncPlatte();
			protokoll(`wecken agent=${agent.id} grund=${grund} gewartet=${ergebnis.gewartetSekunden}s ziel=${ergebnis.zielId} scharf=false zustand=entlassen bedingung="${ergebnis.bedingung}"`);
			return { ...ergebnis, scharf: false };
		}
		beendeWarten(agent, grund);
		syncPlatte();
		protokoll(`wecken agent=${agent.id} grund=${grund} gewartet=${ergebnis.gewartetSekunden}s ziel=${ergebnis.zielId} scharf=${scharf} bedingung="${ergebnis.bedingung}"`);
		return { ...ergebnis, scharf };
	}

	/**
	 * Meldet, dass die Zutat da ist.
	 *
	 * Das Weiterschalten selbst läuft NICHT hier, sondern in
	 * {@link schalteScharf} in einem eigenen Durchlauf: dieser Aufruf kommt aus
	 * einem Horcher, und ein `resume` aus einem Horcher heraus schreibt in eine
	 * Sitzung, in der gerade ein `append` läuft (siehe Modulkopf (D)).
	 *
	 * @param agent - der wartende Agent.
	 * @param grund - warum geweckt wird (für Protokoll und Antwort).
	 * @returns immer undefined; das Ergebnis steht im Protokoll.
	 */
	function wecke(agent, grund) {
		const zustand = zustaende.get(agent);
		if (zustand === undefined || zustand.zielId === undefined) return undefined;
		spaeter(() => schalteScharf(agent, zustand, grund));
		return undefined;
	}

	/**
	 * Der native Team-Dienst, falls dieses Profil ihn hat.
	 *
	 * `ctx.get` wirft, wenn der Dienst fehlt (cordis: „service not found"). Ein
	 * Profil ohne `dsh-experimental-agent-team` hat keine Teams — dann gibt es
	 * auch keinen Aufgaben-Wecker, und dieser Patch bleibt bei der Nachricht.
	 * Derselbe Zugriffsweg wie in `team-board.mjs`.
	 *
	 * @returns der Dienst oder undefined.
	 */
	function teamDienst() {
		try {
			return ctx.get("agentTeams");
		} catch {
			return undefined;
		}
	}

	/**
	 * Die Mitgliedschaft eines Agenten, soweit der Team-Dienst sie kennt.
	 *
	 * `tryMembership` wird bevorzugt, weil es für einen Agenten ohne Team
	 * `undefined` liefert statt zu werfen; ein Dienst ohne diese Methode wird
	 * über `membership` im try/catch gefragt.
	 *
	 * @param agent - der wartende Agent.
	 * @returns das Mitglied, oder undefined (kein Team, kein Dienst, Dienst wirft).
	 */
	function mitgliedschaft(agent) {
		const dienst = teamDienst();
		if (dienst === undefined || dienst === null) return undefined;
		try {
			return typeof dienst.tryMembership === "function"
				? dienst.tryMembership(agent)
				: dienst.membership(agent);
		} catch {
			return undefined;
		}
	}

	/**
	 * Ob ein Agent zu dem Team gehört, dessen Aufgabe gerade fertig wurde.
	 *
	 * Verglichen wird die Team-Kennung: `membership(agent).id` ist bei Lead UND
	 * Teammates die Sitzung der Team-Wurzel, und genau die steht im Ereignis.
	 *
	 * @param agent - der wartende Agent.
	 * @param teamId - die Team-Kennung aus dem Ereignis.
	 * @returns true, wenn das Ereignis diesen Agenten etwas angeht.
	 */
	function gehoertZumTeam(agent, teamId) {
		const mitglied = mitgliedschaft(agent);
		if (mitglied === undefined || mitglied === null) return false;
		try {
			return String(mitglied.id) === teamId;
		} catch {
			return false;
		}
	}

	/**
	 * Ob dieser Agent überhaupt in einem Team ist.
	 *
	 * Nur dann kann ihn eine fertige Team-Aufgabe wecken; die Antwort
	 * `wakes_on` nennt den Aufgaben-Weg deshalb nur für Mitglieder (Modulkopf (E)).
	 *
	 * @param agent - der Agent aus dem Werkzeugaufruf.
	 * @returns true, wenn der Team-Dienst ihn als Mitglied führt.
	 */
	function hatTeam(agent) {
		const mitglied = mitgliedschaft(agent);
		return mitglied !== undefined && mitglied !== null;
	}

	/** Alle laufenden Wartezustände dieses Moduls (für Prüfung und Antwort). */
	function offene() {
		return [...zustaende.entries()].map(([agent, zustand]) => ({
			agent: agent.id,
			zielId: zustand.zielId,
			bedingung: zustand.bedingung,
			von: zustand.von,
			restSekunden: Math.max(0, Math.round((zustand.bis - Date.now()) / 1000))
		}));
	}

	const definition = (defineTool) => defineTool({
		name: WERKZEUG,
		description: [
			"Put your goal into idle so it spends NO continuation rounds until something outside this session arrives. Use it the moment you notice you are blocked on a dependency.",
			"",
			"THE ONE RULE — READ THIS FIRST, IT IS NOT OPTIONAL:",
			"After this tool returns, END YOUR TURN. Immediately. No further tool calls of any kind — not bash, not echo, not read, not a status line, not another await_goal_dependency. One sentence to the human, then nothing.",
			"WHY IT IS ENFORCED BY BEHAVIOUR, NOT BY PROMISE: the disarm only holds while your turn is actually finished. Every further tool call keeps the turn open, and while the turn is open any incoming message re-arms the goal and the round driver fires again. Measured 2026-12-23: awaiting, then a status message and a shell call — the goal was armed again within the same turn and the rounds kept firing. There is no tool that 'ends the turn'; only emitting no tool call ends it. Writing 'I will now end my turn' and then calling a tool is the exact opposite of ending the turn.",
			"",
			"WHEN THIS APPLIES — this is the important part, be generous with it:",
			"- You asked another session (or the human) for something and must wait for the answer.",
			"- You started a background job (a build, a test run, a subagent, a download) and your next step needs its result.",
			"- You need a file, a measurement, or a decision that only the human or another session can produce.",
			"- You told the human what to do and now wait for them to do it (run a command, restart, answer a question, decide between options).",
			"In all of these cases you are BLOCKED — not finished, not idle by choice. Do not keep working in circles around the blocker and do not end the turn just to burn nothing.",
			"",
			"WHAT IT DOES — measured behaviour, not a promise:",
			"1. Your goal is disarmed at once: phase stays 'active', but the round driver sees activation != 'armed' and pushes no further rounds.",
			"2. It re-arms ITSELF. You do nothing, you remember nothing, you run no loop. The triggers are: a matching incoming message for this session, a team task of your team that reaches 'completed', or the expiry of max_wait_seconds.",
			"3. When re-armed, the next round continues the work. You will not be asked to explain what you were waiting for.",
			"You never need to poll, sleep, or re-check. That is the whole point.",
			"",
			"WHAT COUNTS AS 'THE DEPENDENCY ARRIVED': an incoming message in this session's inbox (a goal round itself does NOT count), a team task of your team that reaches 'completed', or the expiry of max_wait_seconds. Expiry is deliberate: a forgotten wait must never stall a goal forever.",
			"",
			"NAME THE SENDER whenever you wait for ONE specific session or teammate: pass `von`. Without it, a greeting from anyone wakes the goal — that is the bug this field closes. Human input always wakes it either way.",
			"",
			"DO NOT use it:",
			"- to end a turn early, or to avoid work you could do in this turn — do everything you can first;",
			"- while a human is available and waiting for your answer — just answer;",
			"- when there is no active goal: then it does nothing, and an incoming message wakes you anyway.",
			"One wait at a time: a second call replaces the first.",
			"",
			"TELL THE HUMAN ONE SENTENCE about what you are waiting for, then end your turn."
		].join("\n"),
		parameters: {
			waiting_for: {
				type: "string",
				required: true,
				description: "One sentence, in plain words, naming what you are waiting for and from whom — for example 'the P8 measurement numbers from strata-hda-experte'. It is shown to the human and written to the log, so name the thing, not the tool."
			},
			von: {
				type: "string",
				description: "Optional. WHO brings the dependency: a teammate name, a session id, or your own subagent's agent id (the subagentId from delegate_task). Give it and only a message from that sender wakes the goal — a greeting from anyone else no longer does. Everything else still wakes it: human input, your own subagent finishing, a team task that reaches completed, and the expiry. Omit it and every incoming message wakes the goal, exactly as before."
			},
			max_wait_seconds: {
				type: "number",
				description: "Safety limit in seconds (5 … 7200, default 900). When it expires the goal is re-armed anyway, so a forgotten wait can never stall a goal forever."
			}
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					waiting: { type: "boolean", required: true, description: "True when the goal is now disarmed and waiting." },
					goal: { type: "string", required: true, description: "Objective of the goal that is waiting, for the human's orientation." },
					wakes_on: {
						type: "array",
						required: true,
						items: { type: "string", enum: ["message", "task", "timeout"] },
						description: "Everything that will re-arm the goal, one entry per way: 'message' (an incoming message — any sender, or only `von` when given; human input always wakes), 'task' (a task of your team reaching 'completed'; listed only for members of a team), 'timeout' (max_wait_seconds). Empty means nothing was disarmed, so nothing will wake it."
					},
					max_wait_seconds: { type: "number", required: true, description: "Effective safety limit in seconds." },
					note: { type: "string", required: true, description: "What the model should tell the human, in one sentence." }
				}
			},
			render: (_args, value) => [{ type: "text", text: JSON.stringify(value) }]
		},
		execute: async function (args, exec) {
			const agent = exec.agent;
			if (agent === undefined) {
				return {
					waiting: false,
					goal: "",
					wakes_on: [],
					max_wait_seconds: 0,
					note: "No agent context; nothing was disarmed."
				};
			}
			let ziel = ctx.goals.get(agent);
			if (ziel === undefined) {
				return {
					waiting: false,
					goal: "",
					wakes_on: [],
					max_wait_seconds: 0,
					note: "This session has no goal. Nothing was disarmed — just end your turn; an incoming message wakes you anyway."
				};
			}
			// Option B (Anordnung Mensch 2026-12-23): Ein pausiertes oder blockiertes
			// Ziel hebst du auf — "resume + disarm + warten" — statt "nichts zu tun" zu
			// melden. Hintergrund: Der Cancel-Round-Pause des Rundentreibers pausiert das
			// Ziel dauerhaft, sobald ein Mensch einen Zug waehrend einer laufenden Goal-
			// Runde abbricht. Ein spaeterer await_goal_dependency muss dann wieder warten
			// koennen, statt in den Early-Return zu laufen und die Resume-Burst-Schleife
			// (Abbruch -> Auto-Pause -> UI-Resume -> Runden-Burst) am Laufen zu lassen.
			// Ein "complete"-Ziel bleibt unberuehrt (dafuer gibt es nichts zu warten).
			if (ziel.phase === "paused" || ziel.phase === "blocked") {
				try {
					ctx.goals.resume(agent, { id: ziel.id, revision: ziel.revision });
				} catch (fehler) {
					return {
						waiting: false,
						goal: ziel.objective,
						wakes_on: [],
						max_wait_seconds: 0,
						note: `The goal is ${ziel.phase} and could not be resumed (${fehler instanceof Error ? fehler.message : String(fehler)}). End your turn.`
					};
				}
				// Nach dem Resume ist das Ziel active+armed mit FRISCHER Revision —
				// neu lesen, damit der Wartezustand die aktuelle Revision traegt.
				ziel = ctx.goals.get(agent);
				if (ziel === undefined) {
					return {
						waiting: false,
						goal: "",
						wakes_on: [],
						max_wait_seconds: 0,
						note: "The goal vanished after resume. End your turn."
					};
				}
			} else if (ziel.phase !== "active") {
				// "complete" (oder eine unbekannte Phase): nichts zu entwaffnet.
				return {
					waiting: false,
					goal: ziel.objective,
					wakes_on: [],
					max_wait_seconds: 0,
					note: `The goal is ${ziel.phase}, so there is nothing to wait for. End your turn.`
				};
			}
			const bedingung = bedingungText(args.waiting_for);
			const von = absenderText(args.von);
			const frist = fristMs(args.max_wait_seconds === undefined ? fristVorgabe : args.max_wait_seconds);
			// Ein laufender Wartezustand wird ersetzt, nicht gestapelt.
			//
			// REIHENFOLGE (korrigiert 2026-11-03): `disarm` kommt VOR dem Loeschen.
			// Vorher stand es umgekehrt: Erst verschwand der alte Wartezustand,
			// dann wurde entwaffnet. Wirft `disarm`, war der Wartezustand weg,
			// waehrend das Ziel entschaerft blieb — dieselbe Haengeform, die uns
			// beim Aufgaben-Wecker zwei Tage gekostet hat (Modulkopf (D)), nur in
			// einem selteneren Pfad: kein Ereignis, keine Frist, niemand weckt.
			// Erst entwaffnen, dann ersetzen. Wirft `disarm`, ist nichts kaputt.
			ctx.goals.disarm(agent);
			if (zustaende.has(agent)) beendeWarten(agent, "ersetzt");
			const zustand = zustandFuer(agent);
			zustand.zielId = ziel.id;
			zustand.revision = ziel.revision;
			zustand.bedingung = bedingung;
			zustand.von = von;
			zustand.seit = Date.now();
			zustand.bis = zustand.seit + frist;
			stelleUhr(agent, zustand, frist, "frist");
			protokoll(`warten agent=${agent.id} ziel=${ziel.id} frist=${Math.round(frist / 1000)}s bedingung="${bedingung}"${von.length === 0 ? "" : ` von=${von}`}`);
			// Issue #4 (1): derselbe Stand jetzt auch auf der Platte — nach einem
			// Plugin-Neustart lebt der Wartende daraus wieder auf.
			syncPlatte();
			// Alle Wege, die das Ziel wieder scharf schalten, als Liste: ein
			// Einzelwert würde über die anderen beiden lügen (Modulkopf (E)).
			const imTeam = hatTeam(agent);
			return {
				waiting: true,
				goal: ziel.objective,
				wakes_on: imTeam ? ["message", "task", "timeout"] : ["message", "timeout"],
				max_wait_seconds: Math.round(frist / 1000),
				note: `The goal is waiting for: ${bedingung}. It continues by itself as soon as ${
					von.length === 0 ? "a message arrives here" : `${von} writes here`
				}${imTeam ? ", or as soon as a task of your team reaches 'completed'" : ""}, at the latest in ${Math.round(frist / 1000)} seconds. ` +
					`NOW END YOUR TURN: write the one sentence to the human and then emit no tool call at all — no bash, no echo, no read, no status message, no second await_goal_dependency. Every further call keeps the turn open, and while the turn is open any incoming message re-arms this goal and the rounds keep firing. Only emitting no tool call ends the turn; that is the whole mechanism, and it is the one thing that breaks if you keep working.`
			};
		},
		presentCall: (args) => ({
			card: "generic",
			title: "Goal waits for a dependency",
			kind: "other",
			rawInput: bedingungText(args.waiting_for)
		})
	});

	ctx.effect(() => {
		let abgemeldet = false;
		let abRegister;

		// Diagnose-Dienst: nur zum Nachsehen von außen, steuert nichts.
		// gemessen 2026-10-29: `ctx.set` verlangt, dass der Name in DIESEM Fiber
		// vorher mit `ctx.provide` angemeldet war (cordis/lib/index.js:785:
		// "cannot set property \"goalAwait\" without provide"). Der Eintrag wurde
		// beim Start abgewiesen und das Werkzeug `await_goal_dependency` gab es
		// nicht. Der Dienst wird hier angemeldet und beim Abbau wieder abgemeldet.
		let abDienst;
		try {
			abDienst = ctx.provide("goalAwait", { offene, wecke });
		} catch (error) {
			protokoll(`warn Diagnose-Dienst goalAwait konnte nicht angemeldet werden: ${String(error?.message ?? error)}`);
		}

		(async () => {
			werkzeugBaustein ??= await ladeKern(PAKET_WERKZEUGE);
			if (abgemeldet) return;
			const defineTool = werkzeugBaustein?.defineTool;
			if (typeof defineTool !== "function") {
				protokoll("warn der Werkzeug-Baustein (defineTool) ist nicht auffindbar; das Werkzeug steht nicht zur Verfuegung.");
				return;
			}
			abRegister = ctx.tools.register(definition(defineTool));
			protokoll("start Werkzeug registriert");
		})();

		// 1. Die Zutat kommt an: eine Nachricht, die zu dem passt, worauf gewartet wird.
		//    Ohne Absenderangabe ist das jede Nachricht außer der Zielrunde selbst.
		const abInbox = ctx.on("agent/inbox/inserted", ({ agent, message }) => {
			if (!istZutat(message, zustaende.get(agent)?.von)) return;
			wecke(agent, "nachricht");
		});

		// 1b. Eine Team-Aufgabe ist fertig: das ist auch eine Zutat, ganz ohne
		//     Nachricht. Wer geweckt wird, entscheidet die Mitgliedschaft, nicht die
		//     Sitzung des Ereignisses — das Ereignis liegt auf der Sitzung der
		//     Team-Wurzel, und ein wartendes Teammitglied soll es trotzdem spüren.
		//
		// DIAGNOSE (03.11., vorübergehend): Gemessen werden soll, ob dieser
		// Horcher überhaupt aufgerufen wird. Zwei Live-Versuche haben gezeigt,
		// dass der Aufgaben-Wecker nicht weckt; die Hypothese "asynchron
		// registriert" ist widerlegt, weil die Registrierung synchron steht.
		// Bleibt die Frage, ob `session/event` den Plugin-Kontext erreicht.
		// Solange diese Zeile steht, protokolliert der Horcher JEDES ankommende
		// Ereignis. Nach der Messung wird sie wieder entfernt.
		//
		// STAND 0.7.0: Die Diagnose ist wieder AUSGEBAUT. Ein Release soll kein
		// Protokoll-Feuerwerk enthalten. Wer die Messung wiederholt, baut die Zeile
		// `protokoll(\`diagnose session/event …\`)` als erste Zeile im Rumpf ein und
		// zieht den sha256-Anker in test/umzug.test.mjs nach.
		const abAufgabe = ctx.on("session/event", (session, event) => {
			if (!istAufgabenWecker(event)) return;
			const teamId = String(event.data.teamId ?? "");
			if (teamId.length === 0) return;
			// Über eine Kopie laufen: ein Wecken kann einen Eintrag beenden,
			// während wir noch über die Map laufen.
			for (const agent of [...zustaende.keys()]) {
				if (!gehoertZumTeam(agent, teamId)) continue;
				wecke(agent, "aufgabe");
			}
		});

		// 2a. EIN EIGENER KIND-SCHritt ist fertig: `subagent/end` (Issue #4 (2)).
		//     Das verspricht die Werkzeugbeschreibung („your own subagent finishing“),
		//     aber der Posteingang liefert es nicht immer — Team-Modus verwirft den
		//     Kernsatz, und bei kaltem Kind liegt die Meldung nur leise da. Der Kern
		//     feuert die Kante unabhängig davon, also hören wir hier direkt. Wecken
		//     NUR wenn `von` gesetzt ist und die Kind-Kennung nennt (Modulkopf (F2)):
		//     ohne Angabe wäre sonst jedes Kind eines anderen Agenten der Wecker —
		//     genau das war der verworfene Bug vom 2026-11-02.
		const abKind = ctx.on("subagent/end", (info) => {
			// Über eine Kopie: ein Wecken darf während des Laufens Einträge löschen.
			for (const [agent, zustand] of [...zustaende.entries()]) {
				if (zustand.zielId === undefined) continue;
				if (!istKindWecker(info, zustand.von)) continue;
				wecke(agent, "kind");
			}
		});

		// 2b. Issue #4 (1): Wer noch wartet, als dieses Plugin neu geladen wurde, lebt
		//     aus der Plattenzeile wieder auf — die Ziele des Rundentreibers bleiben
		//     `active`+`disarmed` liegen (dsh-goal-round-driver/lib/index.js :341),
		//     ohne Uhr wäre niemand mehr wach. Eine kalte Sitzung lässt sich jetzt
		//     nicht scharf schalten; die Frist bleibt bis `agent/created` sie holt.
		try {
			for (const eintrag of leseWachen()) wiederbelebe(eintrag);
			syncPlatte();
		} catch (fehler) {
			protokoll(`warn Neuaufbau: ${String(fehler?.message ?? fehler)}`);
		}

		// 2c. Nachholung für kalte Sitzungen: sobald der Agent anfährt, seinen
		//     Wartezustand von Platte holen (wiederbelebe prüft selbst).
		const abNeu = ctx.on("agent/created", ({ agent }) => {
			try {
				for (const eintrag of leseWachen()) {
					if (String(eintrag.agentId) !== String(agent?.id)) continue;
					wiederbelebe(eintrag);
				}
			} catch (fehler) {
				protokoll(`warn created-Wiederherstellung: ${String(fehler?.message ?? fehler)}`);
			}
		});

		// 2. Ein Agent wird abgebaut: Uhr anhalten, nichts mehr wecken.
		const abWeg = ctx.on("agent/disposed", ({ agent }) => {
			const zustand = zustaende.get(agent);
			if (zustand?.uhr !== undefined) clearTimeout(zustand.uhr);
			zustaende.delete(agent);
			syncPlatte();
		});

		// 3. Der Hinweis im Systemprompt: warten statt Runden verbrennen.
		// 2026-12-22 nachgeschärft auf Anordnung des Menschen: der Zwang zur
		// Nutzung ist jetzt explizit, der Entscheidungsprozess ist verpflichtend.
		const abAbschnitt = ctx.systemPrompt.section({
			name: "tool:goal-await",
			order: ctx.systemPrompt.getSectionOrder("TOOL_GOAL") + 1,
			text: [
				"## Warten ohne Rundenverbrauch — VERPFLICHTEND",
				"",
				`**Die eiserne Regel:** Wenn du auf eine fremde Zutat wartest — die Nachricht eines Teammates, die Antwort des Menschen, eine fertige Team-Aufgabe, das Ergebnis eines Hintergrundjobs — dann MUSST du \`${WERKZEUG}\` aufrufen, bevor du deinen Zug beendest. Das Ziel wird dann entwaffnet und verbraucht KEINE Runden; die passende Zutat schaltet es von selbst wieder scharf.`,
				"",
				`**Der Entscheidungsprozess ist verpflichtend.** Bevor du deinen Zug beendest, stelle dir diese Fragen in dieser Reihenfolge:`,
				"",
				`1. **Habe ich noch einen Auftrag offen, den ich selbst ausführen kann?** (Nicht "irgendwas Interessantes" — einen echten, bereits beauftragten Auftrag.) → Wenn ja: Arbeite ihn ab. Das ist NICHT "weitermachen", das ist Arbeit.`,
				`2. **Warte ich auf eine fremde Zutat?** (Nachricht, Task, Job, Freigabe — etwas, das NICHT in diesem Zug entsteht.) → Wenn ja: Rufe \`${WERKZEUG}\` auf. **SOFORT. Ohne weitere Messungen, Reports oder Zusammenfassungen.** Das Weitermachen ist Warten — und Warten verbrennt Token auf einer einzelnen GPU, ohne Mehrwert.`,
				`3. **Beides verneint?** (Kein Auftrag offen, keine Dependency.) → Dann beende deinen Zug still. Aber prüfe ehrlich: Gibt es wirklich nichts?`,
				"",
				`**Warum das verpflichtend ist:** Alles läuft lokal auf einer einzelnen GPU. Goal-Runden und Token, die ohne Fortschritt verbraucht werden, sind verschwendete Rechenzeit. Niemand bekommt Lob fürs unnötige Verbrennen. \`${WERKZEUG}\` existiert GENAU dafür: es entwaffnet das Ziel, damit keine weiteren Runden laufen, bis die Zutat ankommt.`,
				"",
				`**Nenne mit \`von\` den Absender**, auf den du wartest (z. B. \`von: "doku-graph-experte"\`), sonst weckt dich jede Nachricht. Der Zweck: Nur die Zutat, auf die du wirklich wartest, schaltet das Ziel wieder scharf — nicht das erste, das hereinkommt.`,
				"",
				`**Ausnahme (selten, muss begründet sein):** Du hast ECHTE, bereits beauftragte Parallelarbeit, die du in diesem Zug erledigen kannst, während du wartest. Aber: Als Abteilungsleiter (Lead) hast du KEINE eigene Detailarbeit — die machen deine Experten. Also gilt für dich fast immer Regel 2.`,
				"",
				`**Dauer spam ist verboten:** Rufe \`${WERKZEUG}\` nur auf, wenn du wirklich auf eine konkrete Zutat wartest. Nicht als Füllwerkzeug, nicht "zur Sicherheit", nicht weil du gerade nichts zu tun hast ohne echten Auftrag.`
			].join("\n")
		});

		return () => {
			abgemeldet = true;
			if (typeof abRegister === "function") abRegister();
			if (typeof abDienst === "function") abDienst();
			abInbox?.();
			abAufgabe?.();
			abKind?.();
			abNeu?.();
			abWeg?.();
			abAbschnitt?.();
			for (const zustand of zustaende.values()) {
				if (zustand.uhr !== undefined) clearTimeout(zustand.uhr);
			}
			zustaende.clear();
		};
	}, "goal-await lifecycle");
}
