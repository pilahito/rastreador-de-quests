import assert from "node:assert/strict";
import test from "node:test";
import { evaluarAvisosNuevas, resumenNuevas } from "./avisos.ts";

const sample = [
    { id: "1", name: "Misión A", reward: "Orbs", status: "available" },
    { id: "2", name: "Misión B", reward: "Avatar", status: "inProgress" },
    { id: "3", name: "Misión C", reward: "Marco", status: "available" },
    { id: "4", name: "Misión D", reward: "Orbs", status: "available" },
    { id: "5", name: "Ya cobrada", reward: "Nada", status: "claimed" },
];

test("firstRun no notifica ni abre el panel automáticamente", () => {
    const r = evaluarAvisosNuevas(sample, [], {
        firstRun: true,
        notifyNew: true,
        autoOpenOnNew: true,
        avisosSilenciados: false,
    });
    assert.equal(r.nuevas.length, 0);
    assert.equal(r.abrirPanel, false);
});

test("detecta solo misiones nuevas elegibles y agrupa el resumen", () => {
    const r = evaluarAvisosNuevas(sample, ["1"], {
        firstRun: false,
        notifyNew: true,
        autoOpenOnNew: false,
        avisosSilenciados: false,
    });
    assert.deepEqual(r.nuevas.map(q => q.id), ["2", "3", "4"]);
    assert.equal(r.abrirPanel, false);
    assert.equal(resumenNuevas(r.nuevas), "Misión B, Misión C, Misión D");

    const r4 = evaluarAvisosNuevas(sample, [], {
        firstRun: false,
        notifyNew: true,
        autoOpenOnNew: true,
        avisosSilenciados: false,
    });
    assert.equal(r4.nuevas.length, 4);
    assert.equal(r4.abrirPanel, true);
    assert.equal(resumenNuevas(r4.nuevas), "Misión A, Misión B, Misión C (+1)");
});

test("respeta avisosSilenciados y notifyNew desactivado", () => {
    const r = evaluarAvisosNuevas(sample, [], {
        firstRun: false,
        notifyNew: false,
        autoOpenOnNew: true,
        avisosSilenciados: true,
    });
    assert.equal(r.nuevas.length, 0);
    assert.equal(r.abrirPanel, false);
});
