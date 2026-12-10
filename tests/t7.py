from lib import *
import subprocess, json
def setrange(t,id,val):
    t.ev(f'(()=>{{const e=document.getElementById("{id}");e.value={val};e.dispatchEvent(new Event("input",{{bubbles:true}}));e.dispatchEvent(new Event("change",{{bubbles:true}}))}})()')
def setsel(t,id,val):
    t.ev(f'(()=>{{const e=document.getElementById("{id}");e.value="{val}";e.dispatchEvent(new Event("change",{{bubbles:true}}))}})()')
def v1(t): return t.ev('window.__ryy.state.tracks.find(t=>t.id==="v1").clips.map(c=>({id:c.id,start:c.start,dur:c.duration,speed:c.speed,effect:c.effect,ti:c.transIn.type}))')
with sync_playwright() as p:
    t=T(p); t.open()
    # a) ekspor kosong
    t.pg.click('#exportBtn'); t.pg.wait_for_timeout(300); t.pg.click('#doExport'); t.pg.wait_for_timeout(600)
    msg=t.ev('document.getElementById("toast").textContent'); t.check('ekspor timeline kosong → pesan jelas',('kosong' in msg),msg)
    # b) rasio 9:16
    t.panel('canvas'); t.pg.click('[data-ratio="9:16"]'); t.pg.wait_for_timeout(200)
    d=t.ev('({w:preview.width,h:preview.height,portrait:document.getElementById("stage").classList.contains("portrait"),box:(()=>{const r=document.getElementById("stage").getBoundingClientRect();return r.width/r.height})()})')
    t.check('rasio 9:16: kanvas 720x1280 & stage tidak terdistorsi',d['w']==720 and d['h']==1280 and abs(d['box']-9/16)<0.02,str(d))
    t.pg.click('[data-ratio="16:9"]')
    t.imp(['vidA.webm','vidB.webm']); c=v1(t); A,B=c[0],c[1]
    # d) anti-tabrakan lewat inspektur
    t.ev(f'window.__ryy.state.sel.clipId="{B["id"]}"'); t.panel('clip'); t.pg.wait_for_timeout(150)
    t.pg.fill('#cStart','1'); t.pg.dispatch_event('#cStart','change'); t.pg.wait_for_timeout(200)
    cc=sorted(v1(t),key=lambda x:x['start']); t.check('mengetik posisi yang bertabrakan → digeser tanpa tumpang tindih',cc[0]['start']+cc[0]['dur']<=cc[1]['start']+0.01,str(cc))
    # c) crossfade
    t.ev(f'window.__ryy.state.sel.clipId="{B["id"]}"'); t.panel('transition'); t.pg.wait_for_timeout(150); t.pg.click('#tCross'); t.pg.wait_for_timeout(200)
    cc=sorted(v1(t),key=lambda x:x['start']); ov=cc[0]['start']+cc[0]['dur']-cc[1]['start']; t.check('crossfade menumpangkan klip sebesar durasi transisi',0.3<ov<0.6,f'overlap {ov:.2f} ti={cc[1]["ti"]}')
    mid=cc[1]['start']+ov/2; t.seek_render(mid,700); px=t.px(640,360); print('mid blend px',px)
    t.seek_render(cc[1]['start']+ov+0.3,700); after=t.px(640,360)
    t.check('di tengah crossfade warna campuran (bukan murni klip B)',px!=after,f'{px} vs {after}')
    # f) kecepatan 2x
    t.ev(f'window.__ryy.state.sel.clipId="{A["id"]}"'); t.panel('motion'); t.pg.wait_for_timeout(150); setrange(t,'mSpeed',2); t.pg.wait_for_timeout(150)
    a2=[x for x in v1(t) if x['id']==A['id']][0]; t.check('kecepatan 2× memperpendek durasi klip jadi setengah',abs(a2['dur']-A['dur']/2)<0.1 and a2['speed']==2,str(a2))
    t.ev(f'window.__ryy.state.sel.clipId="{A["id"]}"'); setrange(t,'mSpeed',1)
    # e) efek per klip
    t.seek_render(0.5,700); base=t.ev('Array.from(document.getElementById("preview").getContext("2d").getImageData(0,0,1280,720).data)')
    t.panel('effects'); t.pg.click('[data-seg="fxTarget"] [data-v="clip"]'); t.pg.wait_for_timeout(150); t.pg.click('[data-effect="vintage"]'); t.pg.wait_for_timeout(200)
    eff=t.ev(f'window.__ryy.state.tracks.find(t=>t.id==="v1").clips.find(c=>c.id==="{A["id"]}").effect'); t.check('efek diterapkan ke klip terpilih saja',eff and eff['kind']=='vintage',str(eff))
    t.seek_render(0.5,700); after=t.ev('Array.from(document.getElementById("preview").getContext("2d").getImageData(0,0,1280,720).data)')
    import numpy as np; df=np.abs(np.array(base)-np.array(after)).mean(); t.check('efek klip mengubah piksel preview',df>3,f'{df:.1f}')
    # h) migrasi v4
    r=t.ev('''(async()=>{const c=document.createElement('canvas');c.width=200;c.height=200;c.getContext('2d').fillStyle='#0f0';c.getContext('2d').fillRect(0,0,200,200);
      const blob=await new Promise(r=>c.toBlob(r));const f=new File([blob],'lama.png',{type:'image/png'});
      const miss=await window.__ryy.applyProject({app:'Ryy Motion',version:4,ratio:'9:16',media:[{name:'lama.png',type:'image',file:f}],
       multiTrack:{lanes:[{kind:'visual',visible:true,clips:[{mediaIndex:0,start:0,duration:2,opacity:100}]},{kind:'audio',clips:[]}]},
       overlayLayers:[{type:'text',text:'Lama',start:0,end:2,x:50,y:50,size:54,color:'#fff',keyframes:[{time:0,x:20,y:50,size:54},{time:1,x:80,y:50,size:54}]}],
       settings:{effect:'glitch',effectIntensity:50,text:'',filter:'mono',brightness:100,contrast:100,saturation:100}});
      const s=window.__ryy.state;return {miss,ratio:s.ratio,v1:s.tracks.find(t=>t.id==='v1').clips.length,txt:s.tracks.find(t=>t.id==='txt').clips.map(c=>c.keys.length),fx:s.tracks.find(t=>t.id==='fx').clips.length,filter:s.global.filter}})()''')
    t.check('migrasi proyek v4 → v5 (klip, teks+keyframe, efek, filter)',r=={'miss':0,'ratio':'9:16','v1':1,'txt':[2],'fx':1,'filter':'mono'},str(r))
    t.done()
