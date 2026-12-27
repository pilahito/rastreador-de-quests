import test from "node:test";
import assert from "node:assert/strict";
import { compararProgreso, consolas } from "./consola.ts";

test("identifica Xbox o PlayStation sin dar por hecha la conexión", () => {
    assert.equal(consolas(["PLAY_ON_XBOX"]), "xbox");
    assert.equal(consolas(["PLAY_ON_PLAYSTATION"]), "playstation");
    assert.equal(consolas(["PLAY_ON_XBOX","PLAY_ON_PLAYSTATION"]), "varias");
    assert.equal(consolas(["PLAY_ON_CONSOLE"]), "varias");
});
test("sin lectura, sin cambios y progreso real son distintos", () => {
    const base={progress:0,status:"inProgress"};
    assert.equal(compararProgreso(base),"consoleNoReading");
    assert.equal(compararProgreso(base,{...base}),"consoleUnchanged");
    assert.equal(compararProgreso(base,{...base,progress:.2}),"consoleUpdated");
    assert.equal(compararProgreso(base,{...base,status:"completed"}),"consoleUpdated");
});
