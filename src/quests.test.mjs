import test from "node:test";
import assert from "node:assert/strict";
import { parseQuest } from "./quests.ts";
test("lee los segundos de progreso numéricos y objetos sin inventar valores", () => {
    const base={ id:"1",config:{taskConfigV2:{tasks:{WATCH_VIDEO:{target:60}}}},userStatus:{enrolledAt:Date.now(),progress:{WATCH_VIDEO:{value:12}}}};
    assert.equal(parseQuest(base).progressSeconds,12);
    base.userStatus.progress.WATCH_VIDEO=30;
    assert.equal(parseQuest(base).progressSeconds,30);
    base.userStatus.progress.WATCH_VIDEO={value:"invalid"};
    assert.equal(parseQuest(base).progressSeconds,0);
});
