"use client";

import { loader } from "@monaco-editor/react";

/** Même build que le CSS local (monaco-editor 0.56), servi en local. */
loader.config({
  paths: {
    vs: "/monaco/vs",
  },
});
