from lib import *
with sync_playwright() as p:
    t=T(p,viewport=(915,412),ctx_args={'has_touch':True,'is_mobile':True}); t.open(); t.imp(['vidA.webm','vidB.webm']); t.ev('window.__ryy.state.showAllTracks=false; window.__ryy.ui.renderTimeline()'); t.pg.wait_for_timeout(200)
    X='document.getElementById("tlPlayhead").getBoundingClientRect().x'
    t.ev('window.__ryy.seek(0)'); t.pg.wait_for_timeout(200); x0=t.ev(X)
    cdp=t.ctx.new_cdp_session(t.pg); c=t.pg.locator('.tl-clip').first; b=c.bounding_box()
    t.ev('window.__ryy.state.sel.clipId=null; window.__ryy.ui.renderTimeline()'); before=t.tracks()
    x,y=b['x']+80,b['y']+20
    
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    for i in range(1,11): cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x-i*15,'y':y}]}); t.pg.wait_for_timeout(30)
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); t.pg.wait_for_timeout(800)
    print(t.ev('[document.getElementById("tlScroll").scrollLeft,document.getElementById("tlScroll").scrollWidth,document.getElementById("tlScroll").clientWidth,getComputedStyle(document.querySelector(".tl-clip")).touchAction,window.__ryy.state.sel.clipId]'),x,y,t.ev(f'document.elementFromPoint({x},{y}).className'))
    ph=t.ev('window.__ryy.state.playhead')
    t.check('usap timeline mengubah waktu',ph>1.5,str(ph))
    t.check('garis merah tidak bergerak',abs(t.ev(X)-x0)<1)
    t.check('usap tidak memindahkan klip',before==t.tracks())
    t.ev('window.__ryy.seek(1)'); t.pg.click('#playBtn'); t.pg.wait_for_timeout(1000)
    t.check('saat diputar garis tetap & timeline berjalan',abs(t.ev(X)-x0)<1 and t.ev('document.getElementById("tlScroll").scrollLeft')>80)
    t.pg.screenshot(path='t11.png'); t.done()
