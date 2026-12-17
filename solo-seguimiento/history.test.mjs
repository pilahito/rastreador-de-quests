import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

const original = stripTypeScriptTypes(readFileSync(new URL("./history.ts", import.meta.url), "utf8"));
const harness = original.replace('import * as DataStore from "@api/DataStore";', 'let saved; const DataStore={get:async()=>saved, update:async(_key,fn)=>{saved=fn(saved)}, del:async()=>{saved=undefined}};');
assert.notEqual(harness, original);
const history = await import("data:text/javascript," + encodeURIComponent(harness));
const quest = {id:"1",name:"Prueba",game:"",reward:"",completedAt:100,claimedAt:200};
test("un evento parcial no borra ninguna fecha ya guardada", async () => {
    await history.clearHistory();
    assert.equal(await history.recordHistory([quest]), true);
    assert.equal(await history.recordHistory([{...quest,claimedAt:undefined}]), false);
    assert.equal(await history.recordHistory([{...quest,completedAt:undefined}]), false);
    assert.deepEqual(await history.getHistory(), [quest]);
});
test("la fecha del nuevo canje se añade sin perder la de finalización", async () => {
    await history.clearHistory();
    assert.equal(await history.recordHistory([{...quest,claimedAt:undefined}]), true);
    assert.equal(await history.recordHistory([{...quest,completedAt:undefined,claimedAt:300}]), true);
    assert.deepEqual(await history.getHistory(), [{...quest,claimedAt:300}]);
});
