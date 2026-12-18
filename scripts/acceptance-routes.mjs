import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
export async function checkRoutes(page, output) {
  const before =
    '<p>data-from="A"</p><svg class="pele pele-flowchart"><g class="pele-node" data-id="A"/><g class="pele-edge" data-id="L_0"/></svg>';
  const tagged = before
    .replace('flowchart"', 'flowchart" data-network="1" data-depth="1"')
    .replace('id="A"', 'id="A" data-level="0"')
    .replace(
      'id="L_0"',
      'id="L_0" data-from="A" data-to="B" data-directed="1" data-level="0"',
    );
  assert.equal(await page.evaluate((html) => legacyArea(html), tagged), before);
  const graphs = [
    [
      "유입과 합류",
      "A[하천] --> C[저류조]\nA_ID[빗물] pipe@--> C\nC --> D[여과]\nD --> E[정원]\nD --> F[세척]",
    ],
    [
      "되돌아가는 경로",
      "A[채취] --> B[측정]\nB -->|재검| A\nB -->|통과| C[기록]",
    ],
    ["방향이 없는 연결", "A[북측] --- B[중앙]\nB --- C[남측]"],
  ];
  const md = graphs
    .map(
      ([title, flow]) =>
        "## " + title + "\n\n~~~mermaid\nflowchart LR\n" + flow + "\n~~~",
    )
    .join("\n\n");
  const { html, phases } = await page.evaluate(async (md) => {
    const deck = await compose(
      md,
      {},
      { ...defaults, layoutEngine: "blocks", defaultTheme: "spectrum" },
      {},
      {
        title: "경로 탐색",
        restoreGroup: 1,
        captureVideoArtifact: true,
        host: document,
      },
    );
    const phases = deck.videoArtifactDraft.frames.flatMap((f) => {
      const section = new DOMParser()
        .parseFromString(f.svg, "image/svg+xml")
        .querySelector("[data-motion]");
      return section
        ? JSON.parse(atob(section.getAttribute("data-motion")))
            .parts.filter((x) => x.diagram)
            .map((x) => x.diagram)
        : [];
    });
    return { html: deck.html, phases };
  }, md);
  assert.equal(phases.length, 3);
  assert.equal(phases[0].nodeTimes.filter((t) => t === 0).length, 2);
  assert.equal(phases[0].lineTimes[0], phases[0].lineTimes[1]);
  assert.ok(phases[0].lineTimes[2] > phases[0].lineTimes[1]);
  for (const p of phases.slice(1)) assert.equal(p.nodeTimes, undefined);
  const p = await page.context().browser().newPage({ hasTouch: true });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  try {
    await p.setViewportSize({ width: 1280, height: 720 });
    await p.emulateMedia({ reducedMotion: "no-preference" });
    p.setDefaultTimeout(6000);
    await p.setContent(html);
    const fig = p.locator(".slide:visible .diagram").first();
    await fig.waitFor();
    const node = (id) => fig.locator('.pele-node[data-id="' + id + '"]');
    const traced = async () =>
      fig
        .locator(".pele-edge[data-trace]")
        .evaluateAll((es) => es.map((x) => x.getAttribute("data-id")).sort());
    // The new drawing may still be scaling when its first mark appears.
    // Compare the same view at rest before and after pointer inspection.
    const rest = async () => {
      await p.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const finite=document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime));
        await Promise.allSettled(finite.map(a=>a.finished));
      });
      await p.waitForFunction(()=>!document.querySelector(".slide:not([hidden]) [data-motion-part]"));
      await node("A").hover({trial:true});
      return node("A").boundingBox();
    };
    const box = await rest();
    const slide = p.locator(".slide:visible").first();
    assert.deepEqual(
      await slide.evaluate((el) => {
        el.scrollTo(93, 215);
        return [el.scrollLeft, el.scrollTop];
      }),
      [0, 0],
      "presentation frame must stay fixed during scroll-to-focus",
    );
    // A flowchart mark owns both a route and an item comparison. Test the
    // two live overlays together, after the deferred pointer frame.
    const checkInspectors = async () => {
      await p.locator("#atlas-hint").waitFor({ state: "visible" });
      const visible = await p.evaluate(() => {
        const area = (selector) =>
          document.querySelector(selector).getBoundingClientRect();
        const a = area("#atlas-hint"),
          b = area("#route-hint");
        const pin = area("#atlas-hint button");
        return (
          [a, b].every(
            (r) =>
              r.width > 0 &&
              r.left >= -1 &&
              r.right <= innerWidth + 1 &&
              r.top >= -1 &&
              r.bottom <= innerHeight + 1,
          ) &&
          (a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5) &&
          !!document
            .elementFromPoint(pin.x + pin.width / 2, pin.y + pin.height / 2)
            ?.closest("#atlas-hint button")
        );
      });
      assert.ok(
        visible,
        "route and comparison must share space without collisions",
      );
    };
    for (const [width, height] of [
      [1920, 1080],
      [358, 201],
      [1280, 720],
    ]) {
      await p.setViewportSize({ width, height });
      await p.mouse.move(1, 1);
      await node("A").hover();
      await checkInspectors();
    }
    await node("A").click({ modifiers: ["Shift"] });
    await checkInspectors();
    await p.keyboard.press("Escape");
    await p.mouse.move(1, 1);
    await node("A").hover();
    assert.deepEqual(await traced(), [
      "L_A_C_0",
      "L_C_D_0",
      "L_D_E_0",
      "L_D_F_0",
    ]);
    assert.equal(await fig.locator(".trace-ray").count(), 4);
    await node("C").hover();
    assert.ok((await traced()).includes("pipe"));
    await node("E").hover();
    assert.ok(!(await traced()).includes("L_D_F_0"));
    assert.deepEqual(await rest(), box);
    await node("C").click();
    const zoom = p.locator("#picture");
    assert.equal(
      await zoom.locator('[data-trace="focus"]').getAttribute("data-id"),
      "C",
    );
    await zoom.locator('.pele-node[data-id="E"]').tap();
    assert.equal(
      await zoom.locator('[data-trace="focus"]').getAttribute("data-id"),
      "E",
    );
    for (const [width, height] of [
      [1280, 720],
      [358, 201],
    ]) {
      await p.setViewportSize({ width, height });
      await zoom.locator('.pele-node[data-id="F"]').tap();
      const clean = await p.evaluate(() => {
        const info = document
          .querySelector("#zoom #route-hint")
          ?.getBoundingClientRect();
        if (!info || !info.width) return false;
        return [...document.querySelectorAll("#zoom > button,#pan")].every(
          (e) => {
            const r = e.getBoundingClientRect();
            return (
              info.bottom <= r.top ||
              info.top >= r.bottom ||
              info.left >= r.right ||
              info.right <= r.left
            );
          },
        );
      });
      assert.ok(
        clean,
        "route hint must not obscure controls or diagram at " + width,
      );
      await zoom.locator('.pele-node[data-id="E"]').tap();
    }
    await p.setViewportSize({ width: 1280, height: 720 });
    await p.keyboard.press("Escape");
    await p.locator("#zoom").waitFor({ state: "hidden" });
    await fig.focus();
    await p.keyboard.press("ArrowDown");
    assert.equal(await fig.locator('[data-trace="focus"]').count(), 1);
    // A delayed close and pointer exit in the dialog are unrelated to the
    // keyboard highlight already on the original slide.
    await p.locator("#zoom").evaluate((d) => {
      d.dispatchEvent(new Event("close"));
      d.dispatchEvent(new PointerEvent("pointerout", { bubbles: true }));
    });
    assert.equal(await fig.locator('[data-trace="focus"]').count(), 1);
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.waitForFunction(
      () => !document.body.classList.contains("reactive"),
    );
    await node("A_ID").hover();
    assert.ok((await traced()).includes("pipe"));
    assert.equal(await fig.locator(".trace-ray").count(), 0);
    await p.keyboard.press("ArrowRight");
    await node("A").hover();
    assert.equal((await traced()).length, 3);
    await p.keyboard.press("ArrowRight");
    await node("A").hover();
    assert.equal((await traced()).length, 1);
    await p.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    assert.equal(await p.locator("[data-tracing]").count(), 0);
    assert.deepEqual(errors, []);
    writeFileSync(output + "/routes.html", html);
    return { graphs: 3, edges: phases[0].lineTimes, passes: true };
  } finally {
    await p.close();
  }
}
