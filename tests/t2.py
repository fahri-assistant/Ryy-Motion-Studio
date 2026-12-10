from lib import *
def box(t,cid):
    l=t.pg.locator(f'.tl-clip[data-clip="{cid}"]'); l.scroll_into_view_if_needed(); l.evaluate('e=>{document.querySelector("#tlScroll").scrollLeft=parseFloat(e.style.left)}'); t.pg.wait_for_timeout(80); return l.bounding_box()
def lane_y(t,tid):
    t.pg.locator(f'.tl-body[data-track="{tid}"]').scroll_into_view_if_needed()
    b=t.pg.locator(f'.tl-body[data-track="{tid}"]').bounding_box(); return b['y']+b['height']/2
def clips(t,tid):
    return [x for x in t.tracks() if x['id']==tid][0]['clips']
def drag(t,cid,dx,y=None,grab=0.5,lane=None):
    box(t,cid)
    if lane: y=lane_y(t,lane)
    b=box(t,cid); sx=b['x']+b['width']*grab; sy=b['y']+b['height']/2
    t.pg.mouse.move(sx,sy); t.pg.mouse.down(); t.pg.mouse.move(sx+dx/2,sy if y is None else (sy+y)/2,steps=4); t.pg.mouse.move(sx+dx,sy if y is None else y,steps=4); t.pg.mouse.up(); t.pg.wait_for_timeout(250)
with sync_playwright() as p:
    t=T(p); t.open(); t.imp(['vidA.webm','vidB.webm'])
    t.ev('document.querySelector("#tlScroll").scrollLeft=0')
    v1=clips(t,'v1'); a,b=v1[0]['id'],v1[1]['id']; print(v1)
    # 1. pindah horizontal
    drag(t,b,108)  # 54px/dtk -> +2 dtk
    nb=[c for c in clips(t,'v1') if c['id']==b][0]; t.check('drag horizontal memindahkan klip +2s',abs(nb['start']-6.0)<0.35,str(nb))
    # 2. pindah vertikal ke Video 2
    drag(t,b,0,lane='v2')
    t.check('drag vertikal pindah ke Video 2',len(clips(t,'v2'))==1 and clips(t,'v2')[0]['id']==b,str(t.tracks()[2]))
    # 3. tabrakan: seret vidA ke v2 di atas posisi vidB -> tidak boleh tumpang tindih
    ba=box(t,b); drag(t,a,0,lane='v2')
    v2=sorted(clips(t,'v2'),key=lambda c:c['start']); ok=len(v2)==2 and v2[0]['start']+v2[0]['dur']<=v2[1]['start']+0.01
    t.check('tabrakan diselesaikan tanpa tumpang tindih',ok,str(v2))
    # 4. tidak boleh pindah video ke track audio
    drag(t,a,0,lane='a1'); t.check('video tidak bisa jatuh ke track audio',len(clips(t,'a1'))==0 and len(clips(t,'v2'))==2)
    # 5. trim kanan
    ca=[c for c in clips(t,'v2') if c['id']==a][0]; ba=box(t,a)
    t.pg.mouse.move(ba['x']+ba['width']-4,ba['y']+20); t.pg.mouse.down(); t.pg.mouse.move(ba['x']+ba['width']-4-54,ba['y']+20,steps=5); t.pg.mouse.up(); t.pg.wait_for_timeout(200)
    na=[c for c in clips(t,'v2') if c['id']==a][0]; t.check('trim kanan memendekkan 1s',abs((ca['dur']-na['dur'])-1)<0.25,f"{ca['dur']}->{na['dur']}")
    # 6. trim kiri: in bertambah, start maju
    ba=box(t,a); t.pg.mouse.move(ba['x']+4,ba['y']+20); t.pg.mouse.down(); t.pg.mouse.move(ba['x']+4+54,ba['y']+20,steps=5); t.pg.mouse.up(); t.pg.wait_for_timeout(200)
    na2=[c for c in clips(t,'v2') if c['id']==a][0]; t.check('trim kiri: start maju & in bertambah ~1s',na2['in']>0.7 and na2['start']>na['start']+0.7,str(na2))
    # 7. potong di playhead
    sel=na2; mid=sel['start']+sel['dur']/2; t.ev(f'window.__ryy.seek({mid})'); t.pg.wait_for_timeout(100); t.pg.click('.toolbar .tool[data-k="act:split"]'); t.pg.wait_for_timeout(200)
    v2=sorted(clips(t,'v2'),key=lambda c:c['start']); parts=[c for c in v2 if abs(c['start']-sel['start'])<0.01 or abs(c['start']-mid)<0.01]
    t.check('potong menghasilkan 2 klip menyambung',len(parts)==2 and abs(parts[0]['start']+parts[0]['dur']-parts[1]['start'])<0.01 and parts[1]['in']>parts[0]['in'],str(parts))
    # 8. gandakan
    n0=len(clips(t,'v2')); t.pg.click('.toolbar .tool[data-k="act:dup"]'); t.pg.wait_for_timeout(200); t.check('gandakan menambah 1 klip',len(clips(t,'v2'))==n0+1)
    # 9. hapus (dan tidak muncul lagi)
    n1=len(clips(t,'v2')); t.pg.click('.toolbar .tool[data-k="act:del"]'); t.pg.wait_for_timeout(300); n2=len(clips(t,'v2'))
    t.imp([]) if False else None
    t.check('hapus klip bertahan terhapus',n2==n1-1 and len(clips(t,'v2'))==n1-1,f'{n1}->{n2}')
    # 10. undo/redo
    t.pg.click('#undoBtn'); t.pg.wait_for_timeout(200); t.check('undo mengembalikan klip',len(clips(t,'v2'))==n1)
    t.pg.click('#redoBtn'); t.pg.wait_for_timeout(200); t.check('redo menghapus lagi',len(clips(t,'v2'))==n1-1)
    # 11. kunci track
    first=clips(t,'v2')[0]; t.trk('v2','lock')
    before=box(t,first['id']); drag(t,first['id'],150); after=[c for c in clips(t,'v2') if c['id']==first['id']][0]
    t.check('track terkunci menolak drag',abs(after['start']-first['start'])<0.001,str(after))
    t.trk('v2','lock')
    # 12. sembunyikan track -> hilang dari render
    t.seek_render(first['start']+0.3); shown=t.px(640,360)
    t.trk('v2','vis'); t.ev('window.__ryy.renderPreview()'); hid=t.px(640,360)
    t.check('track tersembunyi tidak dirender',near(hid,[8,10,16],25) and not near(shown,[8,10,16],25),f'{shown} -> {hid}')
    t.pg.screenshot(path='t2.png'); t.done()
