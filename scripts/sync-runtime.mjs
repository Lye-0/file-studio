import { copyFile, readFile, stat } from "node:fs/promises";

export async function syncRuntime(source, destination) {
  try {
    if ((await stat(destination)).size === (await stat(source)).size) {
      const [current, next] = await Promise.all([
        readFile(destination),
        readFile(source),
      ]);
      if (current.equals(next)) return;
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  await copyFile(source, destination);
}
