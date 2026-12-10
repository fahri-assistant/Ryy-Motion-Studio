from lib import *
import subprocess, json
URL='file://'+os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','ryy-motion.html'))
with sync_playwright() as p:
    t=T(p); t.pg.on('dialog',lambda d:d.accept())
    t.pg.goto(URL); t.pg.wait_for_timeout(1200); t.pg.click('#startEditing'); t.pg.wait_for_timeout(300)
    t.check('aplikasi termuat dari file:// tanpa server',t.ev('typeof window.__ryy')=='object')
    t.imp(['vidB.webm','imgA.png'])
    t.check('impor media bekerja',len(t.tracks()[3]['clips'])==2)
    t.seek_render(1.0,800); r=t.px(100,100); t.check('pratinjau merender video',r[0]>200,str(r))
    t.pg.wait_for_timeout(2200); st=t.ev('document.getElementById("saveState").textContent'); t.check('autosave IndexedDB di file://',st.startswith('Tersimpan'),st)
    t.pg.reload(); t.pg.wait_for_timeout(1000); can=not t.ev('document.getElementById("homeContinue").hidden'); t.check('proyek pulih setelah muat ulang (file://)',can)
    t.panel('export') if False else None
    t.pg.click('#homeContinue'); t.pg.wait_for_timeout(2500); t.check('timeline kembali',len(t.tracks()[3]['clips'])==2)
    t.panel('export'); t.pg.wait_for_timeout(200)
    with t.pg.expect_download(timeout=60000) as dl: t.pg.click('#doExport')
    f='/tmp/out_t9.'+dl.value.suggested_filename.split('.')[-1]; dl.value.save_as(f)
    pr=json.loads(subprocess.run(['ffprobe','-v','error','-show_format','-of','json',f],capture_output=True,text=True).stdout); t.check('ekspor dari file:// menghasilkan video',float(pr['format']['duration'])>5,pr['format']['duration'])
    t.done()
