import test from "node:test";
import assert from "node:assert/strict";
import { consultarRelease, estableMasNueva, validarRelease, RELEASES_API } from "./actualizaciones.ts";
test("no instala una versión anterior ni una preversión", () => {
    assert.equal(estableMasNueva("v2.4.1"),false);
    assert.equal(estableMasNueva("v2.5.0-beta.1"),false);
    assert.equal(estableMasNueva("v2.5.0"),true);
    assert.equal(estableMasNueva("v2.5.0","2.5.0"),false);
    assert.equal(estableMasNueva("v2.10.0","2.9.0"),true);
});
test("valida flags, tag y enlace de GitHub", () => {
    const base={draft:false, prerelease:false, tag_name:"v2.5.0"};
    assert.deepEqual(validarRelease({...base,html_url:"https://evil.example/unsafe"}),{
        tipo:"disponible",tag:"v2.5.0",url:"https://github.com/pilahito/rastreador-de-quests/releases/tag/v2.5.0"
    });
    for(const input of [{...base,draft:true},{...base,prerelease:true},{...base,tag_name:"v2.5.0-rc.1"},{...base,tag_name:"../bad"}]) assert.equal(validarRelease(input).tipo,"sinEstable");
});
test("consulta pública sin cookies, redirecciones ni credenciales; trata errores",async()=>{
    assert.equal((await consultarRelease(async(url,opts)=>{
        assert.equal(url, RELEASES_API); assert.equal(opts.credentials,"omit"); assert.equal(opts.redirect,"error");
        return new Response(JSON.stringify({draft:false,prerelease:false,tag_name:"v2.5.0"}));
    })).tipo,"disponible");
    for(const [code,tipo] of [[404,"sinEstable"],[429,"limite"],[403,"limite"],[500,"error"]])
        assert.equal((await consultarRelease(async()=>new Response("",{status:code}))).tipo,tipo);
    assert.equal((await consultarRelease(async()=>{throw Error("offline")})).tipo,"error");
});
