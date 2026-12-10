from lib import *
import subprocess, json, os
def setrange(t,id,val):
    t.ev(f'(()=>{{const e=document.getElementById("{id}");e.value={val};e.dispatchEvent(new Event("input",{{bubbles:true}}));e.dispatchEvent(new Event("change",{{bubbles:true}}))}})()')
with sync_playwright() as p:
    t=T(p); t.open()
    t.imp(['vidA.webm'])
    # audio: musik di Audio 1, sfx di track audio baru
    t.panel('audio')
    with t.pg.expect_file_chooser() as fc: t.pg.click('#audioPick')
    fc.value.set_files([M+'music.ogg']); t.pg.wait_for_timeout(1500)
    a1=[x for x in t.tracks() if x['id']=='a1'][0]['clips']; t.check('musik masuk Audio 1 sebagai klip',len(a1)==1 and abs(a1[0]['dur']-6)<0.2,str(a1))
    music=a1[0]['id']
    # fade-in 1s, fade-out 1s lewat inspektur audio (klip terpilih)
    t.ev(f'window.__ryy.state.sel.clipId="{music}"'); t.panel('audio'); t.pg.wait_for_timeout(200)
    setrange(t,'aVol',80); setrange(t,'aFi',1); setrange(t,'aFo',1)
    m=t.ev(f'(()=>{{const c=window.__ryy.state.tracks.find(t=>t.id==="a1").clips[0];return [c.volume,c.fadeIn,c.fadeOut]}})()')
    t.check('slider volume & fade tersimpan di klip',m==[80,1,1],str(m))
    # track audio kedua + sfx
    t.panel('tracks'); t.pg.click('#trA'); t.pg.wait_for_timeout(200); t.ev('window.__ryy.closeSheet()')
    newa=t.ev('window.__ryy.state.tracks.filter(t=>t.kind==="audio").map(t=>t.id)'); t.check('track audio kedua ada',len(newa)==2,str(newa))
    sec=[i for i in newa if i!='a1'][0]
    t.panel('audio')
    with t.pg.expect_file_chooser() as fc: t.pg.click('#audioPick')
    fc.value.set_files([M+'sfx.wav']); t.pg.wait_for_timeout(1500)
    t.ev(f'(()=>{{const s=window.__ryy.state;const a=s.tracks.find(t=>t.id==="a1");const c=a.clips.find(c=>s.media.find(m=>m.id===c.mediaId).name==="sfx.wav");a.clips=a.clips.filter(x=>x!==c);s.tracks.find(t=>t.id==="{sec}").clips.push(c);window.__ryy.commit();window.__ryy.ui.renderTimeline()}})()')
    sfx=[x for x in t.tracks() if x['id']==sec][0]['clips'][0]
    t.ev(f'(()=>{{const c=window.__ryy.state.tracks.find(t=>t.id==="{sec}").clips[0];c.start=2;c.volume=50;c.duration=2;window.__ryy.commit()}})()')
    print('durasi proyek',t.ev('(()=>{const s=window.__ryy.state;let e=0;s.tracks.forEach(t=>t.clips.forEach(c=>e=Math.max(e,c.start+c.duration)));return e})()'))
    # ---- pemutaran: sinkron video vs playhead ----
    t.ev('window.__ryy.seek(0)'); t.pg.click('#playBtn'); t.pg.wait_for_timeout(2300)
    info=t.ev('(()=>{const s=window.__ryy.state;const v=[...document.querySelectorAll("video")].filter(x=>!x.paused);return {playing:s.playing,head:s.playhead,vt:v.map(x=>x.currentTime)}})()')
    print(info)
    t.check('transport berjalan',info['playing'] and 1.6<info['head']<3.2,str(info['head']))
    t.check('video sinkron dengan playhead (<0.25s)',len(info['vt'])==1 and abs(info['vt'][0]-info['head'])<0.25,str(info))
    t.pg.click('#playBtn'); t.pg.wait_for_timeout(200)
    t.check('jeda menghentikan transport',not t.ev('window.__ryy.state.playing'))
    # ---- ekspor ----
    t.panel('export'); t.pg.wait_for_timeout(200)
    t.ev('(()=>{const s=document.getElementById("eRes");s.value="540";s.dispatchEvent(new Event("change"))})()'); t.pg.wait_for_timeout(200)
    t.ev('(()=>{const s=document.getElementById("eFps");s.value="24";s.dispatchEvent(new Event("change"))})()'); t.pg.wait_for_timeout(200)
    t.ev('(()=>{const s=document.getElementById("eFmt");s.value="webm";s.dispatchEvent(new Event("change"))})()'); t.pg.wait_for_timeout(200)
    print('mp4 didukung:',t.ev('MediaRecorder.isTypeSupported("video/mp4;codecs=avc1")'))
    with t.pg.expect_download(timeout=60000) as dl: t.pg.click('#doExport')
    d=dl.value; path='out_t3.'+d.suggested_filename.split('.')[-1]; d.save_as(path); print('file',d.suggested_filename,os.path.getsize(path))
    pr=json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',path],capture_output=True,text=True).stdout)
    v=[s for s in pr['streams'] if s['codec_type']=='video'][0]; au=[s for s in pr['streams'] if s['codec_type']=='audio']
    dur=float(pr['format'].get('duration',0)); print('ffprobe',v['width'],v['height'],v.get('r_frame_rate'),dur,[a['codec_name'] for a in au])
    t.check('resolusi 960x540',v['width']==960 and v['height']==540)
    t.check('durasi hasil ekspor ≈ timeline 6s',abs(dur-6)<0.5,str(dur))
    t.check('ada stream audio',len(au)==1)
    t.pg.wait_for_timeout(500); t.pg.screenshot(path='t3.png')
    t.done()
