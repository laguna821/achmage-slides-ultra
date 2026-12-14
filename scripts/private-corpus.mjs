// P-027: opt-in aggregate-only harness. This entry point must not emit paths,
// data hashes, document IDs, exception messages, raw stderr or page contents.
import { resolve } from "node:path";
import { compile, launch, observe } from "./private-observe.mjs";
import { localLibrary } from "./private-sampling.mjs";
import { verify } from "./acceptance-private.mjs";
const emit = (x) => process.stdout.write(JSON.stringify(x) + "\n");
const fatal = () => {
  emit({ incomplete: true });
  process.exit(1);
};
process.on("uncaughtException", fatal);
process.on("unhandledRejection", fatal);
const themes = ["signature", "hallym", "spectrum", "bloom"],
  levels = ["adaptive", "dense", "sparse"];
const stats = {};
const accumulate = (phase, part, keys) => {
  const target = (stats[phase] ??= {});
  for (const k of keys) {
    const v = part[k];
    if (!Number.isSafeInteger(v) || v < 0) throw Error("schema");
    target[k] = (target[k] || 0) + v;
  }
};
const label = (err) => {
  const msg = String(err?.message || "");
  if (/snapshot|enumeration|outside|ENOENT/u.test(msg)) return "input";
  if (/no displayable content/i.test(msg)) return "noContent";
  if (/failed the final bounds|safe area/i.test(msg)) return "finalBounds";
  if (/indivisible/i.test(msg)) return "indivisible";
  if (/Cannot read propert|undefined is not an object/i.test(msg))
    return "undefined";
  if (/Maximum call stack/i.test(msg)) return "recursion";
  if (/TypeError/i.test(msg)) return "type";
  if (/SyntaxError/i.test(msg)) return "syntax";
  if (/RangeError/i.test(msg)) return "range";
  if (/too (large|long|tall)|exceed|overflow|fit|잘리|넘|높이|들어가/.test(msg))
    return "fit";
  if (/incomplete deck|no slides|empty/i.test(msg)) return "empty";
  if (/closed|crash|destroyed/.test(msg)) return "host";
  if (/timed out|deadline/.test(msg)) return "timeout";
  if (/diagram|mermaid|pele/i.test(msg)) return "diagram";
  return "other";
};
// Side-by-side relationship audit. Neither the statements nor the intermediate
// alignment keys leave the offline browser. Only the numeric schema from the
// synthetic sentinel is allowed across the aggregate output boundary.
async function compareReadings(bundle, smokeOnly) {
  const original = await compile(resolve("build/v4/p028/base/src"));
  const host = await launch(original);
  try {
    await host.page.evaluate(() => {
      window.previousASU = window.ASU;
    });
    await host.page.addScriptTag({ content: bundle.script });
    const ev = (payload) =>
      host.page.evaluate(observe, {
        ...payload,
        theme: "signature",
        density: "adaptive",
        compare: true,
      });
    const fixture = {
      file: "synthetic.md",
      md: "## Example\n\n접수 → 확인 → 완료",
      assets: [],
    };
    const check = await ev(fixture);
    if (
      !check.before_confirmed ||
      !check.same ||
      !check.after_confirmed ||
      check.added ||
      check.removed ||
      check.blockedStorage ||
      host.requests.length ||
      host.errors.length
    )
      throw Error("sentinel");
    const keys = Object.keys(check);
    if (!Object.values(check).every((v) => Number.isSafeInteger(v) && v >= 0))
      throw Error("schema");
    if (smokeOnly) {
      emit({ smoke: 1, fields: keys.length });
      return;
    }
    const lib = localLibrary();
    let count = 0;
    for (const phase of ["dev", "blind"]) {
      for (const rec of lib.selected[phase]) {
        const t = await ev(lib.input(rec));
        if (
          t.blockedStorage ||
          t.notes !== 1 ||
          host.requests.length ||
          host.errors.length
        )
          throw Error("policy");
        accumulate(phase, t, keys);
        count++;
      }
    }
    emit({
      mode: "interpret",
      source: bundle.bundleSha,
      baseline: original.bundleSha,
      cohorts: lib.selected.summary,
      completed: count,
      stats,
    });
  } finally {
    await host.browser.close();
  }
}
async function main() {
  const mode = process.argv[2];
  if (
    ![
      "base",
      "dev",
      "final",
      "regression",
      "paired",
      "interpret",
      "proof",
    ].includes(mode) ||
    process.env.ASU_LOCAL_ONLY !== "1" ||
    process.env.DEBUG ||
    process.env.PWDEBUG
  )
    throw Error("preflight");
  const bundle = await compile(
    resolve(mode === "base" ? "build/v4/p028/base/src" : "src"),
  );
  const schema = await verify(bundle);
  if (mode === "interpret" || mode === "proof")
    return compareReadings(bundle, mode === "proof");
  const library = localLibrary(),
    corpus = library.selected;
  const paired = mode === "paired";
  const final = mode === "final" || paired,
    recheck = mode === "regression";
  const original = paired
    ? await compile(resolve("build/v4/p028/base/src"))
    : null;
  if (original) await verify(original);
  const jobs = [];
  if (paired)
    for (const x of corpus.dev)
      jobs.push({
        x,
        phase: "reference",
        theme: themes[0],
        density: levels[0],
        repeat: 1,
        deep: corpus.semantic.includes(x),
      });
  for (const phase of recheck
    ? ["blind"]
    : final
      ? ["dev", "blind"]
      : ["dev"]) {
    const repeatSet = corpus.semantic
      .filter((x) => corpus[phase].includes(x))
      .slice(0, 5);
    for (const x of corpus[phase]) {
      jobs.push({
        x,
        phase,
        theme: themes[0],
        density: levels[0],
        repeat: final && repeatSet.includes(x) ? 10 : 1,
        deep: corpus.semantic.includes(x),
      });
    }
  }
  if (final)
    for (const x of corpus.grid)
      for (const theme of themes)
        for (const density of levels) {
          if (theme !== themes[0] || density !== levels[0])
            jobs.push({
              x,
              phase: "matrix",
              theme,
              density,
              repeat: 1,
              deep: false,
            });
        }
  emit({
    mode,
    source: bundle.bundleSha,
    baseline: original?.bundleSha,
    cohorts: corpus.summary,
    planned: jobs.length,
  });
  let cursor = 0,
    completed = 0,
    violations = 0,
    errors = 0,
    failures = 0;
  async function worker() {
    let host, active;
    const close = async () => {
      if (host) await host.browser.close().catch(() => {});
      host = undefined;
    };
    try {
      while (!violations && cursor < jobs.length) {
        const { x, phase, theme, density, repeat, deep } = jobs[cursor++];
        const program = phase === "reference" ? original : bundle;
        if (host && active !== program) await close();
        if (!host) {
          host = await launch(program);
          active = program;
        }
        let timer, answer, reason;
        try {
          const limit = new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(Error("deadline")),
              120000 * repeat,
            );
          });
          answer = await Promise.race([
            host.page.evaluate(observe, {
              ...library.input(x),
              theme,
              density,
              repeat,
              deep,
            }),
            limit,
          ]);
        } catch (e) {
          reason = label(e);
          if (
            (recheck || paired) &&
            reason !== "input" &&
            reason !== "host" &&
            reason !== "timeout"
          ) {
            const probe = await host.page
              .evaluate(async ({ md, file }) => {
                const { parseNote, defaults } = window.ASU;
                try {
                  const gs = await parseNote(
                    md,
                    { getFiles: () => [] },
                    defaults,
                    undefined,
                    file,
                  );
                  if (!gs.length) return "noGroups";
                  if (!gs.some((g) => g.heading || g.blocks.length))
                    return "emptyGroups";
                  if (
                    gs.some((g) =>
                      g.blocks.some(
                        (b) =>
                          b.kind === "code" &&
                          /^(?:mermaid|pele)$/i.test(b.lang),
                      ),
                    )
                  )
                    return "withGraph";
                  return "parsed";
                } catch {
                  return "parseFault";
                }
              }, library.input(x))
              .catch(() => "inspectFault");
            const bucket = [
              "noGroups",
              "emptyGroups",
              "withGraph",
              "parsed",
              "parseFault",
            ].includes(probe)
              ? probe
              : "inspectFault";
            accumulate(phase, { [bucket]: 1 }, [bucket]);
          }
        } finally {
          clearTimeout(timer);
        }
        violations +=
          host.requests.length +
          (answer?.networkRefs ?? 0) +
          (answer?.blockedStorage ?? 0) +
          (answer?.staleCache ?? 0);
        errors += host.errors.length;
        host.errors.length = 0;
        if (reason) {
          failures++;
          accumulate(phase, { [reason + "Failures"]: 1 }, [
            reason + "Failures",
          ]);
          if (reason === "host" || reason === "timeout") await close();
        } else accumulate(phase, answer, schema);
        completed++;
        if (!(completed % 30))
          emit({ completed, failures, violations, errors });
        if (
          host &&
          ((host.runs = (host.runs || 0) + 1) >= 90 || x.length >= 100000)
        )
          await close();
      }
    } finally {
      await close();
    }
  }
  await Promise.all(
    Array.from({ length: paired ? 4 : final ? 3 : 2 }, () => worker()),
  );
  const summary = { mode, completed, failures, errors, violations, stats };
  if (final && !violations && completed === jobs.length) {
    // The desktop host borrows the immutable in-memory payloads. It must
    // never reopen the files or reselect a newer cohort.
    emit({ completed, failures, errors, violations, stats });
    const { runLab } = await import("./private-lab.mjs");
    await runLab({ input: library, selected: corpus }).catch(() => {
      process.exitCode = 1;
    });
    if (process.exitCode) summary.labIncomplete = true;
  }
  emit(summary);
  process.exitCode =
    process.exitCode || violations || completed !== jobs.length
      ? 1
      : failures ||
          errors ||
          Object.entries(stats).some(
            ([phase, t]) =>
              phase !== "reference" &&
              [
                "pendingShown",
                "autoUnresolved",
                "ordinalReview",
                "ordinalMissing",
                "missingNumbers",
                "proseMismatches",
                "headlineWarnings",
                "tagsUnavailable",
                "protectedFailures",
                "variantDiff",
                "longUnits",
                "collapsedPages",
                "unmapped",
                "codeWarnings",
                "valueWarnings",
                "overflowPages",
                "overlapPages",
                "lost",
                "invalid",
                "tableFailure",
                "imageErrors",
                "repeatFailure",
                "unknownChoices",
                "missingImages",
                "fallbackGaps",
                "supportErrors",
              ].some((k) => t[k]),
          )
        ? 2
        : 0;
}
main().catch(fatal);
