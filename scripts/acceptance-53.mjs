import { writeFileSync } from "node:fs";

// Exercise the production renderer, compositor, H.264 encoder, muxer and decoder together.
export async function verifyRecordedMotion(page) {
  const movie = await page.evaluate(async () => {
    const css = window.art.sharedCss;
    if (!css.includes(archetypeCss) || (archetypeCss.match(/transition\s*:/g) ?? []).length !== 13)
      throw Error("Review the built-in transition sheet");
    assertVideoCaptureSafe(window.art, document);
    for (const sharedCss of [
      css + ".author{transition:opacity 1s}",
      ".author{transition:opacity 1s}" + css,
      css.replace("transition:background-color 250ms", "transition:opacity 250ms"),
      css + ".author{animation:fade 1s}",
    ]) {
      let rejected = false;
      try { assertVideoCaptureSafe({ ...window.art, sharedCss }, document); }
      catch (e) { rejected = /authored CSS/.test(e.message); }
      if (!rejected) throw Error("Unrecognized stylesheet was accepted");
    }
    const artifact = await normalizeVideoDeckArtifact(window.art, {
      activeDocument: document,
      vault: { getFiles: () => [] },
      sourcePath: "sample.md",
    });
    const timeline = createVideoTimeline(artifact.frames, 1);
    const compositor = new VideoFrameCompositor(artifact, {
      activeDocument: document,
      directionFrames: timeline.holdFrames,
    });
    const frame = async (n) =>
      compositor.render(sampleVideoTimeline(timeline, n));
    const pixels = async (n) =>
      Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            (await frame(n)).getContext("2d").getImageData(0, 0, 1920, 1080)
              .data,
          ),
        ),
      ).join("-");
    if (
      (await pixels(9)) !== (await pixels(9)) ||
      (await pixels(9)) === (await pixels(0))
    )
      throw Error("energy timing mismatch");
    let buf = new Uint8Array(0);
    const output = {
      partialPath: "sample.mp4",
      sync: async () => {},
      assertIdentity: async () => {},
      getSize: async () => buf.length,
      writeAt: async (data, pos) => {
        if (pos + data.length > buf.length) {
          const bigger = new Uint8Array(pos + data.length);
          bigger.set(buf);
          buf = bigger;
        }
        buf.set(data, pos);
      },
    };
    await encodeVideoToPartialFile({
      output,
      canvas: await frame(0),
      totalFrames: timeline.totalFrames,
      renderFrame: frame,
    });
    const hold = timeline.holdFrames, count = timeline.transitionFrames;
    if (count !== 9 || artifact.frames.length < 2) throw Error("Missing scene change");
    const entry = hold + count;
    const ids = [hold - 1, ...Array.from({length:count}, (_, i) => hold + i), entry, entry + 8, entry + hold - 1];
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext("2d", {willReadFrequently:true});
    ctx.imageSmoothingQuality = "high";
    function capture(source) {
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    function distance(a, b) {
      let sum = 0;
      for (let i = 0; i < a.length; i += 4) {
        sum += Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]);
      }
      return sum / (a.length * 0.75);
    }
    const reference = [];
    for (const n of ids) reference.push(capture(await frame(n)));
    compositor.dispose();
    const video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(new Blob([buf], { type: "video/mp4" }));
    await new Promise((r, reject) => {
      video.onloadeddata = r;
      video.onerror = () => reject(Error("MP4 decode"));
    });
    if (
      video.videoWidth !== 1920 ||
      video.videoHeight !== 1080 ||
      Math.abs(video.duration - timeline.durationSeconds) > 0.04
    )
      throw Error("MP4 metadata");
    const decoded = [], pictures = [];
    for (const n of ids) {
      await new Promise((resolve, reject) => {
        video.onseeked = resolve;
        video.onerror = () => reject(Error("Cannot seek MP4"));
        video.currentTime = (n + 0.25) / timeline.fps;
      });
      decoded.push(capture(video));
      if ([hold-1, hold+4, entry, entry+8, entry+hold-1].includes(n)) {
        pictures.push([n, canvas.toDataURL("image/png").split(",")[1]]);
      }
    }
    const seconds = video.duration;
    URL.revokeObjectURL(video.src);
    const metrics = ids.map((n,i) => ({
      frame:n, error:distance(decoded[i], reference[i]),
      from:distance(decoded[i], reference[0]), to:distance(decoded[i], reference[10]),
      previous:i ? distance(decoded[i], decoded[i-1]) : 0,
    }));
    // Compare decoded pixels with the compositor and both sides of the cut.
    // A hard cut, repeated still or missing entry cue must not pass.
    if (metrics.some(x => x.error > 6) ||
        metrics.slice(1,10).some(x => x.previous < 0.1) ||
        metrics[5].error >= Math.min(metrics[5].from, metrics[5].to) ||
        distance(decoded[11], decoded[10]) < 0.1 || distance(decoded[11], decoded[12]) < 0.1)
      throw Error("MP4 motion mismatch " + JSON.stringify(metrics));
    let bin = "";
    for (let i = 0; i < buf.length; i += 16000)
      bin += String.fromCharCode(...buf.subarray(i, i + 16000));
    return {base64:btoa(bin), metrics, pictures, fps:timeline.fps,
      frameCount:timeline.totalFrames, seconds};
  });
  writeFileSync("build/v2/energy.mp4", Buffer.from(movie.base64, "base64"));
  for (const [n, png] of movie.pictures)
    writeFileSync("build/v2/decoded-" + n + ".png", Buffer.from(png, "base64"));
  const {metrics,fps,frameCount,seconds} = movie;
  writeFileSync("build/v2/decoded.json", JSON.stringify({fps,frameCount,seconds,metrics}, null, 2));
  console.log("MP4 decoded with nine moving transition frames and entrance cues", fps, frameCount, seconds);
}
