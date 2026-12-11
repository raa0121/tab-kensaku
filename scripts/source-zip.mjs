// Builds the human-readable source archive AMO asks for when a submission
// contains bundled code. Written with only Node's standard library so the
// archive can be produced on Windows too, where no zip(1) exists, and so
// no extra dependency enters the lockfile for one release-time task.
import { deflateRawSync } from "node:zlib";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

// .env is excluded by name, not just by .gitignore habit: this archive is
// uploaded to a third party, so credentials must be impossible to include.
const EXCLUDED_DIRS = new Set([".git", "node_modules", "dist", "artifacts", ".browsers"]);
const EXCLUDED_FILES = new Set([".env"]);

async function collect(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const rel = relative(".", path).split(sep).join("/");
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry.name) && rel !== "test/.built") await collect(path, out);
    } else if (!EXCLUDED_FILES.has(entry.name) && !entry.name.endsWith(".zip")) {
      out.push(rel);
    }
  }
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const files = (await collect(".")).sort();
// Fixed timestamp: the archive should depend on the sources alone.
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const chunks = [];
const central = [];
let offset = 0;

for (const name of files) {
  const data = await readFile(name);
  const compressed = deflateRawSync(data, { level: 9 });
  const nameBuf = Buffer.from(name, "utf8");
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed (deflate)
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt16LE(0, 10);
  local.writeUInt16LE(DOS_DATE, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  chunks.push(local, nameBuf, compressed);

  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4);
  entry.writeUInt16LE(20, 6);
  entry.writeUInt16LE(0x0800, 8);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt16LE(0, 12);
  entry.writeUInt16LE(DOS_DATE, 14);
  entry.writeUInt32LE(crc, 16);
  entry.writeUInt32LE(compressed.length, 20);
  entry.writeUInt32LE(data.length, 24);
  entry.writeUInt16LE(nameBuf.length, 28);
  entry.writeUInt32LE(offset, 42);
  central.push(entry, nameBuf);
  offset += local.length + nameBuf.length + compressed.length;
}

const centralBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralBuf.length, 12);
end.writeUInt32LE(offset, 16);

await mkdir("artifacts", { recursive: true });
const out = `artifacts/tab-kensaku-${version}-source.zip`;
await writeFile(out, Buffer.concat([...chunks, centralBuf, end]));
console.log(`${out} (${files.length} files)`);
