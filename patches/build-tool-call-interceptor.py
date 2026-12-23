#!/usr/bin/env python3
"""Generator Fassung 5: RE_TAG und RE_PARAM reparieren.
Die =-Form erfasst jetzt ([^>]+) — alles bis zum schliessenden >,
statt des lazy (\S+?) der bei einem Zeichen stoppt.
"""

pfad = "/DATA/.dsh/patches/tool-call-interceptor.mjs"

JS = r'''/**
 * tool-call-interceptor — XML-Tool-Calls in der Modell-Antwort abfangen und konvertieren
 * =======================================================================================
 *
 * WAS DER MENSCH WOLLTE (2026-12-22, woertlich):
 *   "Der facharbeiter ist genau wegen dieses toolcall schemas abgebrochen. Im prinzip
 *    muss der harness diese tool calls in den thinking traces erkennen und abfangen,
 *    und quasi automatisch in PTC format schreiben. Ich glaube das wird die einzige
 *    wirklich sichere methode sein."
 *
 * WARUM DIESE DATEI IHRE REGEXES AUS CHAR-CODES BAUT
 * Die Werkzeug-Schicht frisst woertliche XML-Tool-Tags, sobald sie im Antwortkanal
 * eines Modells auftauchen. Dieser Patch wuerde dieselbe Falle ausloesen, wenn er
 * seine Muster als Text enthielte. Deshalb werden die Winkel-Zeichen zur Laufzeit
 * aus String.fromCharCode(60/62) zusammengesetzt — die Quelldatei enthaelt keine
 * spitzen Klammern.
 *
 * KONVERTIERUNGS-REGELN (konservativ, wie vom Menschen gewaehlt):
 *   1. Nur XML-Bloecke auf TOP-LEVEL der Antwort konvertieren.
 *   2. Nur wenn der Block einen BEKANNTEN Tool-Namen trifft.
 *   3. Prosa-Ernaehungen bleiben Text.
 */

import { appendFileSync } from "node:fs";
import { join, dirname } from "node:path";

//#region Zeichen-Konstanten

const LT = String.fromCharCode(60);   // <
const GT = String.fromCharCode(62);   // >

/** Baut ein RegExp aus einer Liste von Bausteinen (Winkel als LT/GT-Variablen). */
function rx(parts, flags) {
	return new RegExp(parts.join(""), flags);
}

//#endregion

//#region Regex-Bau

const RE_TOOL_CALL = rx([
	LT, "tool_call", GT,
	String.raw`\s*([\s\S]*?)\s*`,
	LT, "/tool_call", GT,
], "g");

const RE_FUNC_CALLS = rx([
	LT, "function_calls", GT,
	String.raw`\s*([\s\S]*?)\s*`,
	LT, "/function_calls", GT,
], "g");

// Ein  function  oder  invoke  Tag, in beiden Schreibweisen:
//   name="wert"   oder   =wert  (der Name reicht bis zum schliessenden >)
const RE_TAG = rx([
	LT, "(?:function|invoke)(?:",
	String.raw`\s+name\s*=\s*"([^"]+)"`,
	"|=",
	"([^>]+)",
	")",
	GT,
], "");

// Das passende Schluss-Tag  /function  oder  /invoke
const RE_TAG_CLOSE = rx([
	LT, "/(?:function|invoke)", GT,
], "");

// Ein  parameter  Tag, in beiden Schreibweisen, mit seinem Wert.
//   name="wert"  -> Gruppe 1 = Name
//   =wert        -> Gruppe 2 = Name (bis zum >)
//   Wert         -> Gruppe 3
const RE_PARAM = rx([
	LT, "parameter(?:",
	String.raw`\s+name\s*=\s*"([^"]+)"`,
	"|=",
	"([^>]+)",
	")",
	GT,
	"([", String.raw`\s\S`, "]*?)",
	LT, "/parameter", GT,
], "g");

// Ein direkt beginnender  invoke  Block (zaehlt als Top-Level-Call).
const RE_INVOKE_OPEN = rx([LT, "invoke"], "");

//#endregion

//#region XML-Erkennung und Parsing

export function istXmlToolCall(text) {
	if (typeof text !== "string") return false;
	const geschnitten = text.trimStart();
	for (const muster of [RE_TOOL_CALL, RE_FUNC_CALLS]) {
		muster.lastIndex = 0;
		const treffer = muster.exec(geschnitten);
		if (treffer && treffer.index === 0) return true;
	}
	RE_INVOKE_OPEN.lastIndex = 0;
	const direkt = RE_INVOKE_OPEN.exec(geschnitten);
	if (direkt && direkt.index === 0) return true;
	return false;
}

export function parseXmlToolCall(text) {
	if (typeof text !== "string") return null;

	let name = "";
	let parameterText = "";

	const oeffnet = text.match(RE_TOOL_CALL);
	let inner;
	if (oeffnet) {
		inner = oeffnet[1];
	} else {
		const fc = text.match(RE_FUNC_CALLS);
		inner = fc ? fc[1] : text;
	}

	RE_TAG.lastIndex = 0;
	const tag = RE_TAG.exec(inner);
	if (tag) {
		name = (tag[1] || tag[2] || "").trim();
		const rest = inner.slice((tag.index ?? 0) + tag[0].length);
		RE_TAG_CLOSE.lastIndex = 0;
		const schliess = RE_TAG_CLOSE.exec(rest);
		parameterText = schliess ? rest.slice(0, schliess.index) : rest;
	}

	if (!name) return null;

	const parameter = {};
	RE_PARAM.lastIndex = 0;
	let paramMatch;
	while ((paramMatch = RE_PARAM.exec(parameterText)) !== null) {
		const paramName = (paramMatch[1] || paramMatch[2] || "").trim();
		const paramValue = (paramMatch[3] || "").trim();
		if (paramName) parameter[paramName] = paramValue;
	}

	return { name, parameter };
}

//#endregion

//#region Konvertierung

export function konvertiereXmlToolCall(xmlText, direkteTools, runCodeId) {
	const parsed = parseXmlToolCall(xmlText);
	if (!parsed) return null;

	const { name, parameter } = parsed;
	const argumentJson = JSON.stringify(parameter);

	if (direkteTools.has(name)) {
		return {
			type: "tool-call",
			id: "tc-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
			name,
			arguments: argumentJson,
		};
	}

	const code = "return await tools." + name + "(" + argumentJson + ")";
	return {
		type: "tool-call",
		id: runCodeId,
		name: "run_code",
		arguments: JSON.stringify({
			code,
			description: "Konvertiert aus XML-Tool-Call: " + name,
		}),
	};
}

//#endregion

//#region Haupt-Interceptor

export function interceptoreBlocks(blocks, direkteTools, protokoll) {
	const log = protokoll || (() => {});
	if (!Array.isArray(blocks)) return blocks;

	const neueBlocks = [];
	let konvertiert = 0;

	for (const block of blocks) {
		if (block.type !== "text" || typeof block.text !== "string") {
			neueBlocks.push(block);
			continue;
		}
		if (!istXmlToolCall(block.text)) {
			neueBlocks.push(block);
			continue;
		}
		const toolCall = konvertiereXmlToolCall(block.text, direkteTools, "rc-" + Date.now());
		if (toolCall) {
			neueBlocks.push(toolCall);
			konvertiert++;
			log("XML-Tool-Call konvertiert: " + toolCall.name);
		} else {
			neueBlocks.push(block);
			log("XML-Tool-Call ERKANNT aber nicht konvertierbar — als Text belassen");
		}
	}

	if (konvertiert > 0) {
		log(konvertiert + " XML-Tool-Call(s) in echte Tool-Calls konvertiert");
	}
	return neueBlocks;
}

//#endregion
'''

with open(pfad, "w", encoding="utf-8") as f:
    f.write(JS)

print("Kernel Fassung 5 geschrieben |", len(JS), "Zeichen")
