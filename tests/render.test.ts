import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { runCapture } from "../src/capture.js";
import { configSchema } from "../src/config.js";

describe("custom rendering", () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "render test "));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  function capture(output: string, command: string) {
    const config = configSchema.parse({ version: 1, output, render: { command } });
    return runCapture(config, "test.yml");
  }

  it("runs in the consumer directory and copies a fresh PNG to the configured path", async () => {
    const output = join(directory, "new folder", "image.png");
    await capture(output, `node -e "require('fs').copyFileSync('docs/example-screenshot.png', process.env.README_SCREENSHOT_OUTPUT)"`);
    expect(await readFile(output)).toEqual(await readFile("docs/example-screenshot.png"));
  });

  it.each([
    ["node -e \"process.exit(2)\"", /exit code 2/],
    ["node -e \"process.exit(0)\"", /valid PNG/],
    [`node -e "require('fs').writeFileSync(process.env.README_SCREENSHOT_OUTPUT, 'broken')"`, /valid PNG/],
  ] as const)("preserves the previous image when rendering fails with %s", async (command, error) => {
    const output = join(directory, "previous.png");
    await writeFile(output, "previous");
    await expect(capture(output, command)).rejects.toThrow(error);
    expect(await readFile(output, "utf8")).toBe("previous");
  });
});
