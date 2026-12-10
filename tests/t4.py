from lib import *
import subprocess, json, os, base64, io
import numpy as np
from PIL import Image
def setrange(t,id,val):
    t.ev(f'(()=>{{const e=document.getElementById("{id}");e.value={val};e.dispatchEvent(new Event("input",{{bubbles:true}}));e.dispatchEvent(new Event("change",{{bubbles:true}}))}})()')
def setsel(t,id,val):
    t.ev(f'(()=>{{const e=document.getElementById("{id}");e.value="{val}";e.dispatchEvent(new Event("change",{{bubbles:true}}))}})()')
def prev_png(t):
    d=t.ev('document.getElementById("preview").toDataURL("image/png")'); return Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB')
def white_centroid(im):
    a=np.array(im).astype(int); H,W,_=a.shape; band=a[int(H*.62):int(H*.88)]; m=(band.min(axis=2)>225)
    ys,xs=np.nonzero(m); return (xs.mean()/W if len(xs)>30 else None, len(xs))
with sync_playwright() as p:
    t=T(p); t.open(); t.imp(['vidB.webm'])
    # teks
    t.panel('text'); t.pg.fill('#textValue','HALO'); t.pg.click('#addText'); t.pg.wait_for_timeout(300)
    # keyframe via UI
    t.panel('motion'); t.ev('window.__ryy.seek(0)'); t.pg.wait_for_timeout(150)
    t.pg.click('#addKey'); setrange(t,'mX',20); 
    t.ev('window.__ryy.seek(2)'); t.pg.wait_for_timeout(150); setrange(t,'mX',80)
    keys=t.ev('(()=>{const c=window.__ryy.state.tracks.find(t=>t.id==="txt").clips[0];return c.keys.map(k=>[+k.t.toFixed(2),Math.round(k.x)])})()')
    t.check('keyframe X dibuat via UI (0s→20, 2s→80)',keys==[[0,20],[2,80]],str(keys))
    t.seek_render(1.0); im=prev_png(t); cx,n=white_centroid(im); t.check('animasi: teks di tengah pada t=1 (x≈50%)',cx is not None and abs(cx-0.5)<0.05,str((cx,n)))
    t.seek_render(0.5); cx05,_=white_centroid(prev_png(t)); t.check('animasi mulus: t=0.5 → x≈35%',cx05 is not None and abs(cx05-0.35)<0.05,str(cx05))
    # tambah keyframe tengah lalu hapus (uji hapus)
    t.ev('window.__ryy.seek(1)'); t.pg.wait_for_timeout(100); t.pg.click('#addKey'); t.pg.wait_for_timeout(100)
    n3=t.ev('window.__ryy.state.tracks.find(t=>t.id==="txt").clips[0].keys.length'); t.pg.click('[data-kf="1"]'); t.pg.wait_for_timeout(100)
    n2=t.ev('window.__ryy.state.tracks.find(t=>t.id==="txt").clips[0].keys.length'); t.check('tambah & hapus keyframe',n3==3 and n2==2,f'{n3}->{n2}')
    # stiker
    t.panel('stickers'); t.pg.click('[data-sticker="⭐"]'); t.pg.wait_for_timeout(200)
    t.check('stiker menjadi klip',t.ev('window.__ryy.state.tracks.find(t=>t.id==="txt").clips.some(c=>c.kind==="sticker")'))
    # foto di v2 dengan transisi fade 1s mulai 1.5
    t.layer('imgA.png',0)
    t.ev('(()=>{const c=window.__ryy.state.tracks.find(t=>t.id==="v2").clips[0];c.start=1.5;c.duration=1.5;window.__ryy.commit()})()')
    t.panel('transition'); t.pg.wait_for_timeout(200); setsel(t,'tIn','fade'); t.pg.wait_for_timeout(200); setrange(t,'tInD',1)
    t.seek_render(1.75); mid=t.px(640,360)  # alpha smoothstep(.25)=.156 → merah dominan
    t.seek_render(2.6); full=t.px(640,360)
    t.seek_render(1.55); start=t.px(640,360)
    t.check('transisi fade: awal ≈ merah, tengah campuran, akhir biru penuh',start[0]>200 and 0<mid[2]<150 and mid[0]>100 and full[2]>240 and full[0]<20,f'{start} {mid} {full}')
    # efek glitch via UI
    t.ev('window.__ryy.seek(1.0)'); t.panel('effects'); t.pg.click('[data-effect="glitch"]'); t.pg.wait_for_timeout(200)
    t.ev('(()=>{const c=window.__ryy.state.tracks.find(t=>t.id==="fx").clips[0];c.start=1;c.duration=1;c.intensity=100;window.__ryy.commit()})()')
    t.seek_render(1.5); with_fx=np.array(prev_png(t)).astype(int)
    t.trk('fx','vis'); t.ev('window.__ryy.renderPreview()'); no_fx=np.array(prev_png(t)).astype(int)
    t.trk('fx','vis')
    diff=np.abs(with_fx-no_fx).mean(); t.check('efek glitch mengubah piksel nyata (bukan overlay dekor)',diff>1.0,f'mean diff {diff:.2f}')
    t.seek_render(2.8); out_fx=np.array(prev_png(t)).astype(int); t.trk('fx','vis'); t.trk('fx','vis')
    # simpan referensi preview untuk perbandingan dengan ekspor
    refs={}
    for tt in (0.5,1.25,1.75,2.5):
        t.seek_render(tt,700); refs[tt]=prev_png(t)
    # ekspor MP4
    t.panel('export'); t.pg.wait_for_timeout(200)
    setsel(t,'eRes','540'); t.pg.wait_for_timeout(150); setsel(t,'eFps','30'); t.pg.wait_for_timeout(150); setsel(t,'eFmt','mp4'); t.pg.wait_for_timeout(150)
    with t.pg.expect_download(timeout=60000) as dl: t.pg.click('#doExport')
    d=dl.value; path='out_t4.'+d.suggested_filename.split('.')[-1]; d.save_as(path)
    pr=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',path],capture_output=True,text=True).stdout)
    v=[s for s in pr['streams'] if s['codec_type']=='video'][0]
    print('export',d.suggested_filename,v['codec_name'],v['width'],v['height'],pr['format'].get('duration'),[s['codec_name'] for s in pr['streams']])
    t.check('MP4 sungguhan (H.264 di kontainer mp4)',path.endswith('.mp4') and v['codec_name']=='h264' and 'mp4' in pr['format']['format_name'])
    t.check('durasi ≈ timeline 4s',abs(float(pr['format']['duration'])-4)<0.3,pr['format']['duration'])
    for tt,ref in refs.items():
        subprocess.run(['ffmpeg','-y','-loglevel','error','-ss',str(tt),'-i',path,'-frames:v','1','ef.png'])
        ex=Image.open('ef.png').convert('RGB'); a=np.array(ex).astype(int); b=np.array(ref.resize(ex.size)).astype(int)
        mad=np.abs(a-b).mean(); print(f'  t={tt}: MAD preview-vs-export = {mad:.2f}', 'centroid',white_centroid(ex)[0], white_centroid(ref)[0])
        t.check(f'preview ≈ ekspor pada t={tt}',mad<22,f'MAD {mad:.1f}')
    t.done()
