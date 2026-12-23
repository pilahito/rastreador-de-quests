import test from "node:test";
import assert from "node:assert/strict";
import { crearSeguimiento } from "./seguimiento.ts";

test("automático de inicio; pausa no permite tareas y reanudar invalida las anteriores", () => {
    const s = crearSeguimiento();
    const anterior = s.comenzar();
    assert.equal(s.vigente(anterior), true);
    s.cambiar(true);
    assert.equal(s.comenzar(), undefined);
    assert.equal(s.vigente(anterior), false);
    s.cambiar(false);
    assert.equal(s.vigente(anterior), false);
    assert.equal(s.vigente(s.comenzar()), true);
});
test("avisos a los paneles solo cuando cambia el estado, y nunca tras desuscribirse", () => {
    const s = crearSeguimiento();
    const eventos = [];
    const baja = s.suscribir(x => eventos.push(x));
    s.cambiar(true);
    s.cambiar(true);
    s.cambiar(false);
    baja();
    s.cambiar(true);
    assert.deepEqual(eventos, [true, false]);
});
