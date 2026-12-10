from lib import *
import subprocess, json, os
def setsel(t,id,val):
    t.ev(f'(()=>{{const e=document.getElementById("{id}");e.value="{val}";e.dispatchEvent(new Event("change",{{bubbles:true}}))}})()')
def probe(path): return json.loads(subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',path],capture_output=True,text=True).stdout)
with sync_playwright() as p:
    t=T(p); t.open(); t.imp(['vidB.webm'])
    t.panel('export'); t.pg.wait_for_timeout(150)
    setsel(t,'eRes','540'); t.pg.wait_for_timeout(120); setsel(t,'eFps','24'); t.pg.wait_for_timeout(120); setsel(t,'eFmt','webm'); t.pg.wait_for_timeout(120)
    # PNG
    t.ev('window.__ryy.seek(1)'); t.pg.wait_for_timeout(400)
    with t.pg.expect_download() as dl: t.pg.click('#doStill')
    pp='still.png'; dl.value.save_as(pp); from PIL import Image; im=Image.open(pp); t.check('simpan frame PNG 960x540',im.size==(960,540) and im.getpixel((100,100))[0]>200,str(im.size))
    # track video dibisukan → tanpa audio
    t.trk('v1','mute'); t.panel('export')
    with t.pg.expect_download(timeout=60000) as dl: t.pg.click('#doExport')
    f='mute.webm'; dl.value.save_as(f); pr=probe(f)
    t.check('track dibisukan → hasil ekspor tanpa stream audio',not any(s['codec_type']=='audio' for s in pr['streams']),str([s['codec_type'] for s in pr['streams']]))
    t.panel('export'); 
    # suara asli aktif lagi → ada audio
    t.trk('v1','mute')
    t.panel('export'); t.pg.wait_for_timeout(150)
    with t.pg.expect_download(timeout=60000) as dl: t.pg.click('#doExport')
    f='unmute.webm'; dl.value.save_as(f); pr=probe(f); t.check('suara asli video ikut terekspor',any(s['codec_type']=='audio' for s in pr['streams']))
    # batalkan ekspor
    got=[]; t.pg.on('download',lambda d:got.append(d))
    t.panel('export'); t.pg.wait_for_timeout(150); t.pg.click('#doExport'); t.pg.wait_for_timeout(1200)
    t.check('saat ekspor berjalan tombol Batal tampil',t.ev('!document.getElementById("cancelExport").hidden'))
    t.pg.click('#cancelExport'); t.pg.wait_for_timeout(1500)
    st=t.ev('({exp:window.__ryy.state.exporting,toast:document.getElementById("toast").textContent,btn:document.getElementById("exportBtn").textContent})')
    t.check('batal ekspor: state bersih, tanpa unduhan, tombol pulih',not st['exp'] and not got and st['btn']=='Ekspor ↗',str(st))
    # ke latar belakang saat ekspor
    t.pg.click('#doExport'); t.pg.wait_for_timeout(1000)
    t.ev('(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"))})()'); t.pg.wait_for_timeout(1500)
    st=t.ev('({exp:window.__ryy.state.exporting,info:document.getElementById("expInfo").textContent})')
    t.check('pindah ke latar belakang membatalkan ekspor dengan pesan jelas',not st['exp'] and 'latar belakang' in st['info'] and not got,str(st))
    t.done()
