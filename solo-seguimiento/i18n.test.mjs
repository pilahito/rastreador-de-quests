import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const fallback = new URL("./i18n.ts", import.meta.url);
const source = await readFile(fallback, "utf8");
const { t, setLang, getLang } = await import(fallback.href);

test("keys and replacement placeholders match across locales", () => {
    const locales = ["es", "en", "pt"].map(locale => {
        const body = source.split("const " + locale + " = {")[1].split("};")[0];
        return Object.fromEntries([...body.matchAll(/^    (\w+): (".*"),$/gm)].map(([, key, value]) => [
            key, [...JSON.parse(value).matchAll(/\{\w+\}/g)].map(match => match[0]).sort()
        ]));
    });
    assert.ok(Object.keys(locales[0]).length > 70);
    assert.deepEqual(locales[0], locales[1]);
    assert.deepEqual(locales[1], locales[2]);
});

for (const [choice, locale, expected, label] of [
    ["es", "en-US", "es", "Cerrar"],
    ["en", "es-ES", "en", "Close"],
    ["pt", "es-ES", "pt", "Fechar"],
    ["auto", "pt-BR", "pt", "Fechar"],
    ["auto", "es-ES", "es", "Cerrar"],
    ["auto", "ja-JP", "en", "Close"]
]) {
    test(choice + " / " + locale, () => {
        setLang(choice, locale);
        assert.equal(getLang(), expected);
        assert.equal(t("close"), label);
        assert.match(t("notifNearBody", { p: 82 }), /82%/);
    });
}
