import { expose, transfer } from "comlink";
import { detect, warp } from "../lib/scanner/geometry";
const scanner = {
  detect,
  warp(...args: Parameters<typeof warp>) {
    const result = warp(...args);
    return transfer(result, [result.data.buffer]);
  },
};
export type ScannerApi = typeof scanner;
expose(scanner);
