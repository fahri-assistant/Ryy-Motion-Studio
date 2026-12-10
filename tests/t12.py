from lib import *
MOCK="""window.__files={};const dec=s=>atob(s).length;window.Capacitor={isNativePlatform:()=>true,Plugins:{Filesystem:{requestPermissions:async()=>{},writeFile:async o=>{__files[o.directory+'/'+o.path]=dec(o.data)},appendFile:async o=>{__files[o.directory+'/'+o.path]+=dec(o.data)},getUri:async o=>({uri:'file://'+o.path})},Share:{share:async o=>{window.__shared=o}}}}"""
with sync_playwright() as p:
    t=T(p); t.ctx.add_init_script(MOCK); t.open(); t.imp(['vidB.webm']); t.panel('export'); t.pg.click('#doExport'); t.pg.wait_for_selector('#expShare',timeout=60000)
    f=t.ev('__files'); info=t.pg.inner_text('#expInfo'); print(f,info)
    t.check('APK: video tertulis ke Dokumen',any(k.startswith('DOCUMENTS/RyyMotion/') and v>10000 for k,v in f.items()))
    t.pg.click('#expShare'); t.pg.wait_for_timeout(1000); t.check('APK: Bagikan dipanggil',t.ev('!!window.__shared'))
    t.pg.screenshot(path='t12.png'); t.done()
