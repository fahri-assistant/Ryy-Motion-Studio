from lib import *
import os
def tap_clip(t,cid):
    l=t.pg.locator(f'.tl-clip[data-clip="{cid}"]'); l.scroll_into_view_if_needed(); l.tap(); t.pg.wait_for_timeout(250)
def touch_drag(t,cdp,x,y,dx,dy=0,steps=8):
    cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    for i in range(1,steps+1): cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*i/steps,'y':y+dy*i/steps}]})
    cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); t.pg.wait_for_timeout(300)
with sync_playwright() as p:
    t=T(p,viewport=(915,412),ctx_args={'has_touch':True,'is_mobile':True,'device_scale_factor':1.5}); t.open()
    t.ev('window.__ryy.state.showAllTracks=false; window.__ryy.ui.renderTimeline()')
    d=t.ev('({sw:document.documentElement.scrollWidth,iw:innerWidth,sh:document.documentElement.scrollHeight,ih:innerHeight})')
    t.check('landscape 915x412: tidak ada scroll (aplikasi pas layar)',d['sw']<=d['iw']+1 and d['sh']<=d['ih']+1,str(d))
    lay=t.ev('(()=>{const r=e=>document.querySelector(e).getBoundingClientRect();const p=r(".pane-preview");return {l:r(".tb-left").right,pl:p.left,pr:p.right,rl:r(".tb-right").left,pb:p.bottom,tt:r(".timeline").top,tb:r(".timeline").bottom,ih:innerHeight,pv:r("#stage").height}})()')
    t.check('landscape: preview di tengah, fitur kiri-kanan, timeline di bawah',lay['l']<=lay['pl'] and lay['rl']>=lay['pr'] and lay['tt']>=lay['pb']-1 and lay['tb']<=lay['ih']+1 and lay['pv']>130,str(lay))
    t.check('timeline kosong hanya menampilkan Video & Audio',t.ev('document.querySelectorAll(".tl-lane").length')==2)
    tools0=t.ev('[...document.querySelectorAll("#toolbar .tool")].map(b=>b.textContent.trim())'); t.check('toolbar tanpa pilihan: Media, Teks, Stiker, Audio…',tools0[0].endswith('Media') and len(tools0)>=8,str(tools0))
    # impor lewat tombol toolbar Media -> Video/Foto
    t.pg.locator('#toolbar .tool[data-k="media"]').tap(); t.pg.wait_for_timeout(300)
    t.check('ketuk Media membuka panel di samping preview',t.ev('!document.getElementById("sheet").hidden'))
    pv=t.ev('document.querySelector("#stage").getBoundingClientRect().width'); t.check('preview tetap terlihat saat panel terbuka',pv>200,str(pv))
    with t.pg.expect_file_chooser() as fc: t.pg.locator('#addMain').tap()
    fc.value.set_files([M+'vidA.webm',M+'imgA.png',M+'vidB.webm']); t.pg.wait_for_timeout(2500)
    v1=[x for x in t.tracks() if x['id']=='v1'][0]['clips']
    t.check('impor video+foto via sentuh: 3 klip & panel menutup sendiri',len(v1)==3 and t.ev('document.getElementById("sheet").hidden'),str(len(v1)))
    # tap klip -> toolbar kontekstual
    tap_clip(t,v1[2]['id']); tools=t.ev('[...document.querySelectorAll("#toolbar .tool")].map(b=>b.textContent.trim())')
    t.check('klip dipilih → toolbar kontekstual (Potong/Salin/Hapus/Gerak/Transisi…)',all(any(x.endswith(k) for x in tools) for k in ['Potong','Salin','Hapus','Gerak','Transisi','Atur']),str(tools))
    # drag sentuh klip terakhir ke kanan
    b=t.pg.locator(f'.tl-clip[data-clip="{v1[2]["id"]}"]').bounding_box(); cdp=t.ctx.new_cdp_session(t.pg)
    s0=v1[2]['start']; touch_drag(t,cdp,b['x']+b['width']/2,b['y']+b['height']/2,90)
    s1=[x for x in t.tracks() if x['id']=='v1'][0]['clips'][2]['start']; t.check('drag sentuh memindahkan klip',s1>s0+0.8,f'{s0}->{s1}')
    # trim sentuh (tepi kanan)
    tap_clip(t,v1[0]['id'])
    b=t.pg.locator(f'.tl-clip[data-clip="{v1[0]["id"]}"]').bounding_box(); d0=v1[0]['dur']
    touch_drag(t,cdp,b['x']+b['width']-6,b['y']+b['height']/2,-60)
    d1=[x for x in t.tracks() if x['id']=='v1'][0]['clips'][0]['dur']; t.check('trim sentuh memendekkan klip',d1<d0-0.5,f'{d0}->{d1}')
    # potong via toolbar
    t.ev('window.__ryy.seek(1.0)'); tap_clip(t,v1[0]['id']); t.pg.locator('#toolbar .tool[data-k="act:split"]').tap(); t.pg.wait_for_timeout(300)
    n=len([x for x in t.tracks() if x['id']=='v1'][0]['clips']); t.check('Potong dari toolbar menambah klip',n==4,str(n))
    # panel Gerak lalu Selesai
    t.pg.locator('#toolbar .tool[data-k="motion"]').tap(); t.pg.wait_for_timeout(300); t.check('panel Gerak terbuka',t.ev('document.getElementById("panelTitle").textContent').startswith('Gerak'))
    t.pg.locator('#sheetClose').tap(); t.pg.wait_for_timeout(200); t.check('Selesai menutup panel',t.ev('document.getElementById("sheet").hidden'))
    # Lepas pilihan -> toolbar kembali
    t.pg.locator('#toolbar .tool[data-k="act:none"]').tap(); t.pg.wait_for_timeout(200); t.check('Lepas → toolbar umum kembali',t.ev('document.querySelector("#toolbar .tool").textContent.trim().endsWith("Media")'))
    # ketuk ruler seek
    r=t.pg.locator('#tlRuler').bounding_box(); t.pg.touchscreen.tap(r['x']+54*2,r['y']+10); t.pg.wait_for_timeout(200); ph=t.ev('window.__ryy.state.playhead'); t.check('ketuk ruler memindahkan playhead',1.4<ph<2.8,str(ph))
    t.pg.screenshot(path='m_land.png')
    # ---- portrait ----
    t.pg.set_viewport_size({'width':412,'height':915}); t.pg.wait_for_timeout(500)
    d=t.ev('({sw:document.documentElement.scrollWidth,iw:innerWidth,sh:document.documentElement.scrollHeight,ih:innerHeight,hint:!document.getElementById("rotateHint").hidden})')
    t.check('portrait 412x915: tanpa scroll & ada anjuran putar ke landscape',d['sw']<=d['iw']+1 and d['sh']<=d['ih']+1 and d['hint'],str(d))
    t.pg.screenshot(path='m_port.png')
    small=t.ev('[...document.querySelectorAll("#toolbar .tool,#playBtn,.tl-zoom button,#sheetClose")].filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height<34}).length'); t.check('target sentuh ≥34px',small==0,str(small))
    t.done()
