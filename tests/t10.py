from lib import *
with sync_playwright() as p:
    t=T(p); t.open()
    t.imp(['phone.mp4'])
    c=t.tracks()[3]['clips']; m=t.ev('window.__ryy.state.media.map(m=>[m.name,m.type,Math.round(m.duration*10)/10,m.width,m.height])')
    t.check('MP4 H.264+AAC (format video HP) berhasil diimpor',len(c)==1 and abs(c[0]['dur']-3)<0.3,str(m))
    t.imp(['frag.mp4']); fr=t.ev('window.__ryy.state.media.find(m=>m.name==="frag.mp4")'); t.check('MP4 fragmented diimpor',fr is not None and fr['duration']>2,str(fr and fr['duration']))
    # WebM hasil MediaRecorder tanpa durasi (Infinity)
    r=t.ev('''(async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const x=c.getContext('2d');const s=c.captureStream(20);const rec=new MediaRecorder(s,{mimeType:'video/webm;codecs=vp8'});const ch=[];rec.ondataavailable=e=>ch.push(e.data);rec.start(100);
      for(let i=0;i<20;i++){x.fillStyle=`hsl(${i*18} 90% 50%)`;x.fillRect(0,0,320,180);await new Promise(r=>setTimeout(r,60));}
      rec.stop();await new Promise(r=>rec.onstop=r);const f=new File([new Blob(ch,{type:'video/webm'})],'tanpa-durasi.webm',{type:'video/webm'});
      const before=window.__ryy.state.media.length;await window.__ryy.importFiles([f]);const m=window.__ryy.state.media.find(m=>m.name==='tanpa-durasi.webm');return {added:window.__ryy.state.media.length-before,dur:m&&m.duration}})()''')
    t.check('WebM tanpa metadata durasi tetap terbaca (bukan Infinity/0)',r['added']==1 and r['dur'] and 0.5<r['dur']<5,str(r))
    # file rusak + file bagus bersamaan → pesan jelas, file bagus tetap masuk
    n0=len(t.tracks()[3]['clips'])
    t.pg.set_input_files('#fileInput',[M+'rusak.mp4',M+'vidB.webm']); t.pg.wait_for_timeout(4000)
    note=t.ev('document.getElementById("notice")?document.getElementById("notice").innerText:""')
    t.check('file rusak → dialog pesan jelas menyebut nama file',('rusak.mp4' in note) and ('tidak dapat diimpor' in note),note[:160].replace('\n',' | '))
    t.check('file bagus pada batch yang sama tetap masuk timeline',len(t.tracks()[3]['clips'])==n0+1)
    t.pg.click('#notice button'); t.pg.wait_for_timeout(100); t.check('dialog bisa ditutup',t.ev('!document.getElementById("notice")'))
    # HEVC (jika browser tidak bisa mendekode → pesan codec)
    import os
    if os.path.exists(M+'hevc.mp4'):
        before=len(t.ev('window.__ryy.state.media'))
        t.pg.set_input_files('#fileInput',[M+'hevc.mp4']); t.pg.wait_for_timeout(4000)
        note=t.ev('document.getElementById("notice")?document.getElementById("notice").innerText:""'); after=len(t.ev('window.__ryy.state.media'))
        print('HEVC: diimpor' if after>before else 'HEVC: ditolak ->',note[:200].replace('\n',' | '))
        t.check('HEVC: ditangani (diimpor atau pesan codec jelas)',after>before or 'codec' in note.lower() or 'tidak' in note.lower())
    t.done()
