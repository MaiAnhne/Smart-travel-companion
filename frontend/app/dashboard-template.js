import { readFile } from "node:fs/promises";
import path from "node:path";

export async function readDashboardFile(filename, encoding = "utf8") {
  try {
    return await readFile(path.join(process.cwd(), "dashboard-web", filename), encoding);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return readFile(path.join(process.cwd(), "../backend/app/web", filename), encoding);
  }
}

export function readDashboard() {
  return readDashboardFile("index.html");
}

