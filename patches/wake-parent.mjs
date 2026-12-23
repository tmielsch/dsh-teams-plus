/**
 * wake-parent — ein Subagent kann seinen Eltern-Agenten wecken
 * =============================================================
 *
 * WAS DER MENSCH WOLLTE (Anordnung 2026-12-22):
 * "Weil ich halt Freund flacher Hierarchien und nicht so dieses absolut
 *  diktatorische Top-Down [bin]." + "WakeParent sollte geliefert werden."
 *
 * DAS PROBLEM
 * Ein Subagent (Worker, Red-Team) wird fertig, aber sein Eltern-Agent
 * (Experte) ist abgebaut (nach Neustart, Takeover, etc.). Der Elternteil
 * wird nicht geweckt — die Arbeit steht still. Bisher konnte NUR der
 * Lead (Ancestor) wecken; ein Kind konnte nicht nach oben.
 *
 * DIE LOESUNG
 * Ein Werkzeug `wake_parent`, das ein Agent fuer sich AUFRAUFT und damit
 * seinen DIRECTEN Elternteil weckt. Ein Kind weckt also seinen Eltern —
 * flach, ohne Meldekette, ohne dass der Lead dazwischenfunken muss.
 *
 *-authority: Das Werkzeug use den Ancestor-Wake-Pfad des subagents-
 * Dienstes (ctx.subagents.wake, gebaut 2026-12-22). Der Aufrufer ist der
 * lebende Agent, der das Werkzeug aufruft; authorizeWake prueft die
 * durable Abstammungskette (Kind -> Elternteil). Ein Agent kann nur SEINEN
 * eigenen Elternteil wecken — authorizeWake lehnt Fremde ab.
 *
 * WARUM EIN EIGENES PLUGIN
 * Ein Root-Plugin-Tool ist fuer ALLE Agenten sichtbar (Lead, Experten,
 * Worker) — im Gegensatz zu den Team-Tools, die nur in Team-Member-Scope
 * installiert werden (install(agent, ctx, config) im tool-agent-team).
 * Ein Worker hat KEINE Team-Mitgliedschaft, sieht die Team-Tools also
 * nicht. Dieses Plugin haengt das Werkzeug in den Root-Kontext.
 */

export const name = "wake-parent";

/** Cordis-Dienste: subagents fuer ctx.subagents.wake, tools fuer die Registrierung. */
export const inject = ["tools", "subagents", "agents"];

/**
 * Hängt das Modul in den Host.
 *
 * @param ctx - der Cordis-Kontext des Profils.
 */
export function apply(ctx, config = {}) {
	/**
	 * Das Werkzeug `wake_parent`. Ein Agent ruft es auf, um seinen
	 * directen Elternteil zu wecken.
	 */
	const definition = {
		name: "wake_parent",
		description: "Wake your direct parent agent. Use this when you are a subagent (worker) and your parent (expert/lead) is not live (asleep, decommissioned after restart) but you have finished work it is waiting for. This wakes the parent via the harness wake service; the parent's session is resumed and it receives your message. Only your OWN direct parent can be woken — authorizeWake rejects strangers.",
		parameters: {
			message: {
				type: "string",
				required: true,
				description: "The message your parent receives when it wakes. Self-contained: what you finished and what it should do next."
			},
			target_id: {
				type: "string",
				required: false,
				description: "Optional: the parent session id to wake. Defaults to YOUR direct parent (from your session header). Only needed if you know the parent id and want to be explicit."
			}
		},
		async execute(args, exec) {
			const caller = exec.agent;
			if (caller === void 0) {
				return { isError: true, content: [{ type: "text", text: "wake_parent requires a calling agent." }] };
			}

			// Ziel-Elternteil bestimmen: explizit oder aus dem Session-Header.
			let targetId = args.target_id;
			if (targetId === void 0 || targetId === "") {
				const parentSession = caller.session?.header?.parentSession;
				if (parentSession === void 0 || parentSession === "") {
					return { isError: true, content: [{ type: "text", text: "Kein Elternteil ermittelbar: keine parentSession im Session-Header und kein target_id angegeben." }] };
				}
				targetId = parentSession;
			}

			try {
				// Der Ancestor-Wake-Pfad: ctx.subagents.wake(targetId, content, authority).
				// authority = { kind: "ancestor", agent: caller } — authorizeWake prueft,
				// dass der Caller ein Live-Ancestor des Ziels ist (durable Kette).
				const result = await ctx.subagents.wake(
					targetId,
					[{ type: "text", text: args.message }],
					{ kind: "ancestor", agent: caller }
				);
				return {
					content: [{
						type: "text",
						text: `Elternteil ${targetId} geweckt. Die Nachricht wurde zugestellt.`
					}]
				};
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				return { isError: true, content: [{ type: "text", text: `Wake fehlgeschlagen: ${message}` }] };
			}
		}
	};

	ctx.tools.register(definition);
}
