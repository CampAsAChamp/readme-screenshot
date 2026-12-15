import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { MacOSWindowConfig } from "./config.js";

const runFile = promisify(execFile);

const windowLookup = String.raw`
import AppKit

func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
}

guard CGPreflightScreenCaptureAccess() else {
    fail("Allow your terminal or editor in System Settings → Privacy & Security → Screen & System Audio Recording, then reopen it and retry.")
}

let environment = ProcessInfo.processInfo.environment
guard let bundleID = environment["README_SCREENSHOT_BUNDLE_ID"],
      let title = environment["README_SCREENSHOT_WINDOW_TITLE"] else {
    fail("Missing macOS window lookup settings.")
}
let appPIDs = Set(NSRunningApplication.runningApplications(withBundleIdentifier: bundleID).map(\.processIdentifier))
let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
    as? [[String: Any]] ?? []

for window in windows {
    if let pid = window[kCGWindowOwnerPID as String] as? pid_t, appPIDs.contains(pid),
       window[kCGWindowLayer as String] as? Int == 0,
       window[kCGWindowName as String] as? String == title,
       let id = window[kCGWindowNumber as String] as? CGWindowID {
        print(id)
        exit(0)
    }
}
fail("No visible window titled \"\(title)\" found for \(bundleID). Open the window and bring it onto the current desktop.")
`;

export async function captureMacOSWindow(config: MacOSWindowConfig, output: string): Promise<void> {
  if (process.platform !== "darwin") {
    throw new Error("macOS window capture requires a Mac with an active desktop session.");
  }

  const { stdout } = await runFile(
    "/usr/bin/swift",
    ["-e", windowLookup],
    {
      timeout: 30_000,
      env: {
        ...process.env,
        README_SCREENSHOT_BUNDLE_ID: config.bundle_id,
        README_SCREENSHOT_WINDOW_TITLE: config.window_title,
      },
    },
  ).catch((error: { stderr?: string }) => {
    throw new Error(error.stderr?.trim() || "Could not look up the macOS window. Check that the Xcode command line tools are installed.");
  });

  await runFile("/usr/sbin/screencapture", ["-x", "-o", "-a", "-l", stdout.trim(), "-t", "png", output]);
}
