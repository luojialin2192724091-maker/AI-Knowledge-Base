import { spawn } from 'child_process';
import path from 'path';
import os from 'os';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Ensure Rust cargo and compiler toolchains are in PATH
const cargoBin = path.join(os.homedir(), '.cargo', 'bin');
const w64Bin = 'D:\\dev\\w64devkit\\bin';

const env = { ...process.env };
const currentPaths = (env.PATH || env.Path || '').split(path.delimiter);

if (fs.existsSync(cargoBin) && !currentPaths.includes(cargoBin)) {
  currentPaths.unshift(cargoBin);
}
if (fs.existsSync(w64Bin) && !currentPaths.includes(w64Bin)) {
  currentPaths.unshift(w64Bin);
}
const updatedPath = currentPaths.join(path.delimiter);
env.PATH = updatedPath;
env.Path = updatedPath;

// Target the official @tauri-apps/cli entrypoint
const tauriBin = path.resolve(rootDir, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
const args = process.argv.slice(2);

const child = spawn(process.execPath, [tauriBin, ...args], {
  cwd: rootDir,
  env,
  stdio: 'inherit'
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
