// Prüft Syntax der Skripte, JSON-Dateien und dass alle verwendeten Übersetzungsschlüssel in beiden Sprachen existieren.
import {execFileSync} from "node:child_process";
import {readFileSync, readdirSync} from "node:fs";
import path from "node:path";

const root = "module";
const read = (file) => readFileSync(path.join(root, file), "utf8");
let failed = false;
const fail = (message) => {
  console.error(`FEHLER: ${message}`);
  failed = true;
};

const scripts = readdirSync(path.join(root, "scripts")).filter((f) => f.endsWith(".js"));
for (const file of scripts) execFileSync(process.execPath, ["--check", path.join(root, "scripts", file)], {stdio: "inherit"});

const manifest = JSON.parse(read("module.json"));
for (const file of [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map((l) => l.path)]) {
  try {
    read(file);
  } catch {
    fail(`module.json verweist auf fehlende Datei ${file}`);
  }
}

const sources = [...scripts.map((f) => read(`scripts/${f}`)), ...readdirSync(path.join(root, "templates")).map((f) => read(`templates/${f}`))].join("\n");
const keys = new Set();
for (const match of sources.matchAll(/DHV\.([A-Za-z]+(?:\.[A-Za-z]+)*)/g)) keys.add(match[1]);
for (const match of sources.matchAll(/\bt\("([A-Za-z]+)"/g)) keys.add(match[1]);
for (const language of manifest.languages) {
  const data = JSON.parse(read(language.path)).DHV;
  for (const key of keys) {
    if (key.split(".").reduce((node, part) => node?.[part], data) === undefined) fail(`${language.path}: Schlüssel DHV.${key} fehlt`);
  }
}

if (failed) process.exit(1);
console.log(`OK: ${scripts.length} Skripte, ${keys.size} Übersetzungsschlüssel, Version ${manifest.version}`);
