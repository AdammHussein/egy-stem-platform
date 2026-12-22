#!/usr/bin/env bash
# تحويل فيديو إلى HLS مشفّر (AES-128) بجودتين: 480p و 720p
#
# الاستخدام:
#   ./encode.sh lesson.mp4 arduino-s1 https://us-central1-egy-stem.cloudfunctions.net/getKey
#
# الناتج:
#   out/<id>/      -> ده اللي بيترفع على R2 (مفيهوش المفتاح)
#   keys/<id>.key  -> المفتاح السري. متترفعوش على R2 ولا على Git
set -euo pipefail

if [ "$#" -ne 3 ]; then
  echo "Usage: $0 input.mp4 video-id key-endpoint-url"; exit 1
fi

IN="$1"; ID="$2"; KEY_ENDPOINT="$3"
OUT="out/$ID"
mkdir -p keys
rm -rf "$OUT"; mkdir -p "$OUT/v0" "$OUT/v1"

# 1) مفتاح عشوائي 16 بايت (AES-128)
openssl rand 16 > "keys/$ID.key"

# 2) ملف key_info: السطر 1 = رابط المفتاح اللي هيتكتب في الـplaylist
#                 السطر 2 = مكان ملف المفتاح على جهازك
#                 السطر 3 = IV عشوائي للفيديو
IV_HEX=$(openssl rand -hex 16)
printf '%s\n%s\n%s\n' "${KEY_ENDPOINT}?v=${ID}" "keys/$ID.key" "$IV_HEX" > "keys/$ID.keyinfo"

# 3) التحويل: جودتين، قطع 6 ثواني، تشفير
ffmpeg -y -i "$IN" \
  -filter_complex "[0:v]split=2[a][b];[a]scale=-2:480[v480];[b]scale=-2:720[v720]" \
  -map "[v480]" -map 0:a:0 -map "[v720]" -map 0:a:0 \
  -c:v libx264 -preset medium -profile:v main -pix_fmt yuv420p -c:a aac -b:a 96k \
  -b:v:0 800k -maxrate:v:0 900k -bufsize:v:0 1600k \
  -b:v:1 1400k -maxrate:v:1 1500k -bufsize:v:1 2800k \
  -g 48 -keyint_min 48 -sc_threshold 0 \
  -f hls -hls_time 6 -hls_playlist_type vod \
  -hls_key_info_file "keys/$ID.keyinfo" \
  -hls_segment_filename "$OUT/v%v/seg_%04d.ts" \
  -master_pl_name master.m3u8 \
  -var_stream_map "v:0,a:0 v:1,a:1" \
  "$OUT/v%v/index.m3u8"

KEY_HEX=$(od -An -tx1 "keys/$ID.key" | tr -d ' \n')

echo
echo "تم ✅"
echo "1) ارفع المجلد:  rclone copy $OUT r2:egy-stem-videos/$ID"
echo "2) في Firestore اعمل مستند  videoKeys/$ID  فيه الحقل:"
echo "     keyHex = $KEY_HEX"
echo "3) واعمل مستند  videos/$ID  فيه:  courseId = (رقم الكورس) , title = (اسم الدرس)"
