import { cases } from "./atlas-fixtures.mjs";
import { execFileSync } from "node:child_process";
import { statSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const film = [];
const opts = { encoding: "utf8", windowsHide: true };
for (const e of cases) {
  const key = e.provider + "-" + e.kind,
    file = "build/atlas/atlas/" + key + ".mp4";
  const data = JSON.parse(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-show_format", "-show_streams", "-of", "json", file],
      opts,
    ),
  );
  const [stream] = data.streams;
  assert.equal(data.streams.length, 1);
  assert.equal(stream.codec_name, "h264");
  assert.equal(stream.width, 1280);
  assert.equal(stream.height, 720);
  assert.ok(
    !/KIAT|[A-Z]:[\\/]+Users[\\/]|file:\/\/|@(?:gmail|naver|daum)\.|회의록/i.test(
      JSON.stringify([data.format.tags, stream.tags]),
    ),
  );
  const seconds = Number(stream.duration);
  assert.ok(seconds >= 8 && seconds <= 12, key + " duration " + seconds);
  execFileSync(
    "ffmpeg",
    [
      "-nostdin",
      "-v",
      "error",
      "-xerror",
      "-threads",
      "1",
      "-i",
      file,
      "-f",
      "null",
      "-",
    ],
    opts,
  );
  film.push({
    key,
    seconds,
    bytes: statSync(file).size,
    frames: Number(stream.nb_frames),
  });
}
const seconds = film.map((o) => o.seconds);
assert.equal(film.length, 79);
console.log({
  decoded: film.length,
  seconds: [Math.min(...seconds), Math.max(...seconds)],
  frames: film.reduce((s, r) => s + r.frames, 0),
});
writeFileSync("build/atlas/decoded.json", JSON.stringify(film, null, 2));
