#!/bin/sh
# Borrows three from the turborepo-nextjs checkout: the prototype must not add a dependency to Mira.
cd "$(dirname "$0")" && NODE_PATH="${THREE_FROM:-$HOME/Dev/open-source/turborepo-nextjs/apps/web/node_modules}" bun build world.js --format=iife --minify --banner "/*! Contains three.js. Copyright 2010-2026 three.js authors. MIT License: https://github.com/mrdoob/three.js/blob/dev/LICENSE */" --outfile world.bundle.js
