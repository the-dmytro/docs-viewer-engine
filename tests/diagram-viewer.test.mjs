import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("../features/diagram-viewer.js", import.meta.url), "utf8");

test("exports diagram enhancement through the lazy feature registry", () => {
  const sandbox = { window: {} };
  sandbox.window.window = sandbox.window;
  runInNewContext(source, sandbox);
  assert.equal(typeof sandbox.window.DocsEngineFeatures["diagram-viewer"].enhanceAll, "function");
});

test("closed lightbox stays hidden even when a theme sets display on it", () => {
  const css = readFileSync(new URL("../engine.css", import.meta.url), "utf8");
  assert.match(css, /\.diagram-lightbox\[hidden\]\s*\{\s*display:\s*none;/);
});

test("full-screen viewer keeps the theme custom properties mermaid 13 stores on the svg", () => {
  assert.doesNotMatch(source, /svg\.removeAttribute\("style"\)/);
  assert.match(source, /prop\.indexOf\("--"\) !== 0/);
});

test("mermaid's auto-render on script load skips blocks until our config is applied", async () => {
  const mermaidSource = readFileSync(new URL("../features/mermaid.js", import.meta.url), "utf8");
  const attrs = new Map();
  const block = {
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k),
  };
  const events = [];
  const window = { matchMedia: () => ({ matches: false, addEventListener() {} }) };
  const sandbox = { window, console, setInterval, clearInterval };
  sandbox.document = {
    querySelectorAll: () => (attrs.has("data-processed") ? [] : [block]),
    createElement: () => ({}),
    body: {
      appendChild(script) {
        events.push(["script runs", attrs.has("data-processed")]);
        sandbox.mermaid = window.mermaid = {
          initialize: (cfg) => events.push(["initialize", cfg.theme]),
          run: async () => events.push(["run", attrs.has("data-processed")]),
        };
        script.onload();
      },
    },
  };
  runInNewContext(mermaidSource, sandbox);
  await window.DocsEngineFeatures.mermaid.runMermaid();
  assert.deepEqual(events, [["script runs", true], ["initialize", "neutral"], ["run", false]]);
});

test("mermaid frame styles do not apply to the svg, which carries the class since mermaid 13", () => {
  const css = readFileSync(new URL("../engine.css", import.meta.url), "utf8");
  assert.match(css, /\.article \.mermaid:not\(svg\) \{/);
});
