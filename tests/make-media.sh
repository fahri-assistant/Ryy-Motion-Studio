#!/bin/bash
# Membuat media uji dengan ffmpeg ke tests/media/
mkdir -p media && cd media
ffmpeg -y -loglevel error -f lavfi -i "testsrc2=size=640x360:rate=30:duration=4" -f lavfi -i "sine=frequency=440:duration=4" -c:v libvpx -b:v 1M -c:a libopus -shortest vidA.webm
ffmpeg -y -loglevel error -f lavfi -i "color=c=red:size=640x360:rate=30:duration=3" -f lavfi -i "sine=frequency=880:duration=3" -c:v libvpx -b:v 1M -c:a libopus -shortest vidB.webm
ffmpeg -y -loglevel error -f lavfi -i "color=c=blue:size=400x400:duration=1" -frames:v 1 imgA.png
ffmpeg -y -loglevel error -f lavfi -i "sine=frequency=220:duration=6" -c:a libopus music.ogg
ffmpeg -y -loglevel error -f lavfi -i "sine=frequency=660:duration=3" sfx.wav
ffmpeg -y -loglevel error -f lavfi -i "testsrc2=size=1280x720:rate=30:duration=3" -f lavfi -i "sine=frequency=500:duration=3" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest -movflags +faststart phone.mp4
ffmpeg -y -loglevel error -f lavfi -i "testsrc2=size=1280x720:rate=30:duration=3" -c:v libx264 -pix_fmt yuv420p -movflags frag_keyframe+empty_moov frag.mp4
head -c 200000 /dev/urandom > rusak.mp4
ffmpeg -y -loglevel error -f lavfi -i "testsrc2=size=640x360:rate=30:duration=2" -c:v libx265 -pix_fmt yuv420p -tag:v hvc1 hevc.mp4 2>/dev/null || true
