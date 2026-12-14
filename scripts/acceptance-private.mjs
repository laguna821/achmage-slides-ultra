import { compile, launch, observe } from "./private-observe.mjs";
import { describe, select } from "./private-sampling.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
export async function verify(bundle, geometryCheck = false) {
  const { browser, page, requests, errors } = await launch(bundle);
  try {
    const canary = "DO_NOT_PUBLISH_SENTINEL_7f91";
    const shot =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    const sample = {
      file: canary + ".md",
      assets: [{ name: "tiny.png", path: "tiny.png", base64: shot }],
      md: [
        "# " + canary,
        "A separate paragraph.",
        "## Two",
        "- One\n- Two",
        "![file](tiny.png)",
        "![offline](https://example.invalid/inert.png)",
        "| Key | Value |\n|---|---|\n| A | 2 |\n| B | 4 |",
        "| Empty | Heading |\n|---|---|",
        "~~~ts\nconst x = true;\n~~~",
      ].join("\n\n"),
      theme: "signature",
      density: "adaptive",
      repeat: 2,
      deep: true,
    };
    const a = await page.evaluate(observe, sample);
    assert(!JSON.stringify(a).includes(canary));
    assert(Object.values(a).every((n) => Number.isSafeInteger(n) && n >= 0));
    assert.equal(a.decks, 1);
    assert.equal(a.images, 1);
    assert.equal(a.externalImages, 1);
    assert(a.fallback >= 1);
    assert.equal(a.tables, 2);
    assert.equal(a.tableRows, 2);
    assert.equal(a.listItems, 2);
    for (const key of [
      "lost",
      "invalid",
      "networkRefs",
      "blockedStorage",
      "staleCache",
      "repeatFailure",
      "variantDiff",
      "imageErrors",
      "missingImages",
      "unknownChoices",
      "tableFailure",
      "fallbackGaps",
      "tagsUnavailable",
    ])
      assert.equal(a[key], 0, key);
    assert.equal(errors.length, 0);
    assert.equal(requests.length, 0);
    if (geometryCheck) {
      const geometry = await page.evaluate(observe, {
        ...sample,
        assets: [],
        repeat: 1,
        deep: false,
        md: [
          "$$x^2 = \\frac{a^2}{b}$$",
          "수식 $\\frac{1}{2}$ 뒤에 이어지는 문장.",
          "~~~text\n" +
            "\t".repeat(80) +
            "abc\n" +
            "a" +
            " ".repeat(2020) +
            "\n~~~",
        ].join("\n\n"),
      });
      assert.equal(
        geometry.codeWarnings +
          geometry.overflowPages +
          geometry.collapsedPages,
        0,
      );
      const numbered = await page.evaluate(observe, {
        ...sample,
        assets: [],
        repeat: 1,
        deep: false,
        md: "7. First\n   - North\n8. Second\n   - South",
      });
      assert.equal(numbered.ordinalMatched, 2);
      assert.equal(numbered.ordinalReview + numbered.ordinalMissing, 0);
      const continued = await page.evaluate(observe, {
        ...sample, assets: [], repeat: 1, deep: false,
        md: "13. " + "한글 and English. ".repeat(400) + "\n14. Next item",
      });
      assert(continued.pages > 2);
      assert.equal(continued.ordinalMatched, 2);
      assert.equal(continued.ordinalMissing + continued.ordinalReview, 0);
    }
    const denied = await page.evaluate(async () => {
      let n = 0;
      for (const key of [
        "localStorage",
        "indexedDB",
        "caches",
        "sessionStorage",
      ])
        try {
          void window[key];
        } catch {
          n++;
        }
      try {
        await fetch("https://example.invalid/no-network");
      } catch {
        n++;
      }
      return n;
    });
    assert.equal(denied, 5);
    return Object.keys(a);
  } finally {
    await browser.close();
  }
}
if (
  import.meta.url ===
  (await import("node:url")).pathToFileURL(process.argv[1]).href
) {
  const docs = Array.from({ length: 80 }, (_, i) =>
    describe("# Document " + i + "\n\n" + i + " apples."),
  );
  const cohort = select([...docs, docs[0]], { hold: 30, target: 20 });
  assert.equal(cohort.summary.groups, 80);
  assert(!cohort.dev.some((a) => cohort.blind.includes(a)));
  assert.deepEqual(
    select(docs.reverse(), { hold: 30, target: 20 }).blind.map((x) => x.id),
    cohort.blind.map((x) => x.id),
  );
  const keys = await verify(await compile(resolve("src")), true);
  console.log({
    pass: true,
    fields: keys.length,
    outputs: "counts only",
    offline: true,
    memory: true,
  });
}
