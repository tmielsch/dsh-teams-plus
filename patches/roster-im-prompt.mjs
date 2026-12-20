// roster-im-prompt — der Team-Roster als lebender Teil des Systemprompts.
//
// Bei jeder Prompt-Zusammenstellung: wenn die anfragende Sitzung in einem Team
// ist, das MINDESTENS EIN Teammitglied hat, erscheint hier Name, Rolle und
// Zuständigkeit jedes Mitglieds. Kein Status, kein Modell — beides darf nicht
// broadcastet werden (Status ändert sich laufend, Modell kann gewechselt
// werden); beides wird gezielt per list_agents abgefragt.
//
// Warum teammates.length > 0 und nicht tryMembership (Red-Team 2026-12-20):
// tryMembership gibt für JEDE Root-Sitzung {role:"lead"} zurück — auch für
// eine Chat-Sitzung ohne Team; undefined kommt nur für Subagenten mit
// Descriptor zurück (dsh-experimental-agent-team/lib/index.js:420–426).
//
// Nicht-Team-Sitzungen, Leads ohne Mitglieder, Promptbau ohne Initiator und
// Dienstfehler liefern "" — der Prompt bleibt dann byte-identisch.

export const name = "roster-im-prompt";
export const inject = ["agents", "agentTeams", "systemPrompt"];

// Sicherheitsnetz: nie mehr Zeilen rendern als das System je erlaubt
// (Obergrenze ist 16; 24 lässt Luft für künftige Caps).
const MAX_ZEILEN = 24;

export function apply(ctx) {
	function renderRoster() {
		try {
			const agents = ctx.agents;
			const teams = ctx.agentTeams;
			if (!agents || !teams) return "";

			const agent = typeof agents.currentInitiator === "function"
				? agents.currentInitiator()
				: undefined;
			if (!agent) return "";

			const membership = teams.tryMembership(agent);
			if (!membership) return "";

			const rows = teams.listMembers(agent);
			if (!Array.isArray(rows)) return "";

			// DER GUARD (korrigiert nach Red-Team): nur rendern, wenn echte
			// Teammitglieder existieren. Deckt beide nicht unterscheidbaren
			// Fälle ab: Chat-Sitzung ohne Team UND Lead ohne Mitglieder.
			const teammates = rows.filter((row) => row && row.role === "teammate");
			if (teammates.length === 0) return "";

			const zeilen = [];
			for (const row of rows.slice(0, MAX_ZEILEN)) {
				if (!row || typeof row.name !== "string" || row.name === "") continue;
				const rolle = row.role === "lead" ? "Lead" : "Teammitglied";
				const beschreibung = typeof row.description === "string" && row.description.trim() !== ""
					? " — " + row.description.trim()
					: "";
				zeilen.push("- " + row.name + " (" + rolle + ")" + beschreibung);
			}
			if (zeilen.length === 0) return "";

			return [
				"## Team-Roster — wer ist zuständig",
				...zeilen,
			].join("\n");
		} catch {
			return "";
		}
	}

	const abSchnitt = ctx.systemPrompt.context({
		name: "teams-plus:roster",
		order: 140,
		text: renderRoster,
	});

	return () => {
		if (typeof abSchnitt === "function") abSchnitt();
	};
}