// Learn more https://docs.expo.dev/guides/customizing-metro
const path = require('node:path');
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

// Git worktrees under .claude/worktrees/ each carry a full node_modules. Without this,
// Metro crawls and watches them and its file watcher times out on start ("Failed to start watch mode").
// Anchored to this project, so Metro started from inside a worktree does not block its own files.
const anchored = (...segments) =>
  path
    .join(__dirname, ...segments)
    .split(/[\\/]/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[\\\\/]');
// website/ is a separate Vite app with its own nested node_modules; the app bundle never imports it.
config.resolver.blockList = [
  ...[config.resolver.blockList ?? []].flat(),
  new RegExp(`^${anchored('.claude', 'worktrees')}[\\\\/].*`),
  new RegExp(`^${anchored('website')}[\\\\/].*`),
];

// Several worktrees run Metro and Jest at once; cap workers so Node does not exhaust RAM (Kacper, 2026-11-28).
config.maxWorkers = 2;

module.exports = config;
