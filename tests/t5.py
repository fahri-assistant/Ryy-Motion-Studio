from lib import *
import json
def setrange(t,id,val):
    t.ev(f'(()=>{{const e=document.getElementById("{id}");e.value={val};e.dispatchEvent(new Event("input",{{bubbles:true}}));e.dispatchEvent(new Event("change",{{bubbles:true}}))}})()')
SIG='JSON.stringify(window.__ryy.state.tracks)'
with sync_playwright() as p:
    t=T(p); t.pg.on('dialog',lambda d:d.accept()); t.open()
    t.imp(['vidA.webm','vidB.webm'])
    t.panel('text'); t.pg.fill('#textValue','Simpan aku'); t.pg.click('#addText'); t.pg.wait_for_timeout(200)
    t.panel('motion'); t.pg.click('#addKey'); setrange(t,'mS',150)
    t.panel('effects'); t.pg.click('[data-effect="vintage"]'); t.pg.wait_for_timeout(200)
    t.ev('(()=>{const c=window.__ryy.state.tracks.find(t=>t.id==="v1").clips[0];c.volume=70;c.fadeOut=0.8;c.look={filter:"mono",brightness:110,contrast:100,saturation:100};window.__ryy.state.tracks.find(t=>t.id==="v2").locked=true;window.__ryy.commit()})()')
    t.pg.wait_for_timeout(2200)
    t.check('autosave menandai Tersimpan',('Tersimpan' in t.ev('document.getElementById("saveState").textContent')),t.ev('document.getElementById("saveState").textContent'))
    sig=t.ev(SIG); nclips=t.ev('window.__ryy.state.tracks.reduce((a,t)=>a+t.clips.length,0)')
    # reload (tutup/buka halaman)
    t.pg.reload(); t.pg.wait_for_timeout(900)
    t.check('tombol Lanjutkan proyek muncul setelah muat ulang',not t.ev('document.getElementById("homeContinue").hidden'))
    t.pg.click('#homeContinue'); t.pg.wait_for_timeout(2500)
    sig2=t.ev(SIG); t.check('timeline identik setelah pemulihan',sig==sig2,f'{len(sig)} vs {len(sig2)}')
    m=t.ev('window.__ryy.state.media.map(m=>[m.name,m.missing,Math.round(m.duration*10)/10])'); t.check('media dipulihkan dari IndexedDB (tidak hilang)',len(m)==2 and not any(x[1] for x in m) and m[0][2]>3,str(m))
    t.seek_render(1.0,800); px=t.px(640,360); t.check('pratinjau merender media hasil pulihan',sum(px)>20 and px!=[8,10,16],str(px))
    t.check('pengaturan klip tetap (volume/fade/look/kunci/keyframe)',t.ev('(()=>{const s=window.__ryy.state.tracks;const c=s.find(t=>t.id==="v1").clips[0];const x=s.find(t=>t.id==="txt").clips[0];return c.volume===70&&c.fadeOut===0.8&&c.look.filter==="mono"&&s.find(t=>t.id==="v2").locked&&x.keys.length===1&&s.find(t=>t.id==="fx").clips[0].effect==="vintage"})()'))
    # file proyek JSON
    t.panel('project')
    with t.pg.expect_download() as dl: t.pg.click('#exportJson')
    jp='proj.json'; dl.value.save_as(jp); j=json.load(open(jp)); t.check('JSON proyek berisi track & media tanpa file biner',j['format']=='ryy-motion' and len(j['media'])==2 and 'file' not in j['media'][0] and len(j['tracks'])==5)
    # proyek baru lalu buka JSON → media hilang → tautkan ulang
    t.pg.click('#newProject'); t.pg.wait_for_timeout(400); t.check('proyek baru mengosongkan timeline',t.ev('window.__ryy.state.tracks.every(t=>t.clips.length===0)&&window.__ryy.state.media.length===0'))
    t.panel('project'); t.pg.set_input_files('#projectInput',jp); t.pg.wait_for_timeout(900)
    t.check('JSON dimuat: klip ada, media ditandai hilang',t.ev('window.__ryy.state.tracks.reduce((a,t)=>a+t.clips.length,0)')==nclips and t.ev('window.__ryy.state.media.every(m=>m.missing)'))
    t.check('pesan media hilang tampil di panel Proyek','media hilang' in t.ev('document.getElementById("panelContent").innerText'))
    t.seek_render(1.0); t.check('media hilang digambar sebagai penanda (bukan crash)',t.errs==[] )
    t.pg.set_input_files('#relinkInput',[M+'vidA.webm',M+'vidB.webm']); t.pg.wait_for_timeout(2000)
    t.check('tautkan ulang memulihkan media',t.ev('window.__ryy.state.media.every(m=>!m.missing)'))
    t.seek_render(1.0,800); px=t.px(640,360); t.check('setelah tautan ulang pratinjau tampil lagi',sum(px)>20,str(px))
    # undo setelah restore
    t.done()
