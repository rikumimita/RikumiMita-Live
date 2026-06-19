"use client";

import { useEffect } from "react";
import { runtime } from "./runtime";

/**
 * Initialises the runtime once for the app's lifetime and hands components the
 * shared instance. The runtime is a module singleton, so the init() guard makes
 * React StrictMode's double-mount in dev a no-op.
 */
export function useRikumiRuntime() {
  useEffect(() => {
    void runtime.init();
  }, []);
  return runtime;
}
