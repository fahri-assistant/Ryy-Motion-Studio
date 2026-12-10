from playwright.sync_api import sync_playwright
import os
M=os.path.join(os.path.dirname(os.path.abspath(__file__)),'media')+'/'
class T:
    def __init__(s,pw,viewport=(1366,800),ctx_args=None):
        s.b=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        s.ctx=s.b.new_context(viewport={'width':viewport[0],'height':viewport[1]},accept_downloads=True,**(ctx_args or {}))
        s.pg=s.ctx.new_page(); s.errs=[]
        s.pg.on('pageerror',lambda e:s.errs.append('PAGEERR '+str(e)))
        s.pg.on('console',lambda m: s.errs.append('CONSOLE '+m.text) if m.type=='error' and 'ERR_NAME_NOT_RESOLVED' not in m.text else None)
        s.pass_=0; s.fail=0
    def open(s):
        s.pg.goto('http://localhost:5199/'); s.pg.wait_for_timeout(500); s.pg.click('#startEditing'); s.pg.wait_for_timeout(200); s.ev('window.__ryy.state.showAllTracks=true; window.__ryy.ui.renderTimeline()')
    def ev(s,js): return s.pg.evaluate(js)
    def check(s,name,cond,info=''):
        if cond: s.pass_+=1; print('  PASS',name,info)
        else: s.fail+=1; print('  FAIL',name,info)
    def panel(s,name):
        s.ev(f'window.__ryy.showPanel("{name}")'); s.pg.wait_for_timeout(180)
    def trk(s,tid,do):
        s.panel('tracks'); s.pg.click(f'.trk[data-t="{tid}"] [data-do="{do}"]'); s.pg.wait_for_timeout(150); s.ev('window.__ryy.closeSheet()'); s.pg.wait_for_timeout(100)
    def layer(s,f,at=0):
        s.ev(f'window.__ryy.seek({at})'); s.panel('media')
        with s.pg.expect_file_chooser() as fc: s.pg.click('#addLayer')
        fc.value.set_files(M+f); s.pg.wait_for_timeout(1500)
    def imp(s,files):
        s.pg.set_input_files('#fileInput',[M+f for f in files]); s.pg.wait_for_timeout(1500)
    def seek_render(s,t,wait=500):
        s.ev(f'window.__ryy.seek({t})'); s.pg.wait_for_timeout(wait); s.ev('window.__ryy.renderPreview()')
    def px(s,x,y):
        return s.ev(f'(()=>{{const c=document.getElementById("preview");const d=c.getContext("2d").getImageData({x},{y},1,1).data;return [d[0],d[1],d[2]]}})()')
    def tracks(s):
        return s.ev('window.__ryy.state.tracks.map(t=>({id:t.id,kind:t.kind,clips:t.clips.map(c=>({id:c.id,kind:c.kind,start:+c.start.toFixed(3),dur:+c.duration.toFixed(3),in:c.in}))}))')
    def done(s):
        print('ERRORS:',s.errs); print(f'RESULT pass={s.pass_} fail={s.fail}'); s.b.close()
def near(a,b,tol=40): return all(abs(x-y)<=tol for x,y in zip(a,b))
